import { EventEmitter } from "node:events";

import type { EntityManager } from "@mikro-orm/core";
import { User } from "@nest-boot/auth";
import { OrderDirection } from "@nest-boot/graphql-connection";
import type { BaseQueue, QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { Logger } from "@nestjs/common";
import type { Job as BullmqJob } from "bullmq";

import { createAuthServices } from "../../test/auth.fixture.js";
import { testRepositories } from "../../test/fixtures/repositories.fixture.js";
import { CleanupJob } from "../jobs/cleanup.job.js";
import { SyncJob } from "../jobs/sync.job.js";
import { JobService } from "./job.service.js";
import type { JobVisibilityService } from "./job-visibility.service.js";

afterEach(() => vi.restoreAllMocks());

/**
 * Creates a queue identity without opening Redis connections.
 * @param name - Queue name.
 * @returns Source queue identity.
 */
function source(name: string) {
  return {
    name,
    qualifiedName: `test:${name}`,
    getJob: vi.fn<BaseQueue["getJob"]>().mockResolvedValue(undefined),
    queueEvents: new EventEmitter(),
  };
}

/**
 * Creates the service with registered queues and an observable snapshot sink.
 * @param sources - Validated singleton queues, including the internal queue.
 * @param workspaceEnabled - Whether Auth provides workspace services.
 * @returns Service and snapshot submission mock.
 */
function createService(
  sources: ReturnType<typeof source>[],
  workspaceEnabled = true,
) {
  const add = vi
    .fn<(...args: unknown[]) => Promise<void>>()
    .mockResolvedValue(undefined);
  const upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
  const internal = source("job");
  const manager = {
    getQueues: () => [...sources, internal],
    stop: vi
      .fn<(...args: unknown[]) => Promise<void>>()
      .mockResolvedValue(undefined),
  };
  const auth = createAuthServices();
  const service = new JobService(
    testRepositories({}).job,
    {} as EntityManager,
    Object.assign(new SyncJob(), { queue: internal, add }),
    Object.assign(new CleanupJob(), { upsertJobScheduler }),
    manager as unknown as QueueManager,
    auth.users,
    workspaceEnabled ? auth.workspaces : null,
    { pairs: [] } as unknown as JobVisibilityService,
  );
  return {
    add,
    upsertJobScheduler,
    service,
    manager,
    internal,
  };
}

it("subscribes to existing business readers and skips its own queue", async () => {
  const email = source("email");
  const reports = source("reports");
  const { service, internal, upsertJobScheduler } = createService([
    email,
    reports,
  ]);
  await service.onModuleInit();
  expect(upsertJobScheduler).toHaveBeenCalledExactlyOnceWith(
    "cleanup",
    { pattern: "0 0 * * *", tz: "UTC" },
    {},
  );
  expect(email.queueEvents.listenerCount("waiting")).toBe(1);
  expect(reports.queueEvents.listenerCount("waiting")).toBe(1);
  expect(internal.queueEvents.listenerCount("waiting")).toBe(0);
  await service.onModuleDestroy();
});

it.each([
  {
    event: "completed",
    args: { returnvalue: { saved: true } },
    expected: {
      status: "completed",
      returnValue: { saved: true },
      finishedAt: 2000,
    },
  },
  {
    event: "failed",
    args: { failedReason: "failed" },
    expected: { status: "failed", failedReason: "failed", finishedAt: 2000 },
  },
])(
  "preserves $event metadata when the original Redis job is gone",
  async ({ event, args, expected }) => {
    const email = source("email");
    const { service, add } = createService([email]);
    await service.onModuleInit();
    try {
      email.queueEvents.emit(event, { jobId: "42", ...args }, "2000-3");
      await vi.waitFor(() => {
        expect(add).toHaveBeenCalledExactlyOnceWith(
          {
            eventId: "2000-3",
            data: { queue: "email", jobId: "42", ...expected },
          },
          {
            deduplication: {
              id: JSON.stringify(["test:email", "2000-3"]),
              ttl: 86400000,
            },
          },
        );
      });
    } finally {
      await service.onModuleDestroy();
    }
  },
);

it.each(["waiting", "progress"])(
  "captures the stored job and applies the %s event payload",
  async (event) => {
    const email = source("email");
    email.getJob.mockResolvedValue({
      name: "send",
      data: { userId: "alice" },
      priority: 7,
      progress: 10,
      returnvalue: null,
      failedReason: null,
      timestamp: 1000,
      processedOn: 1500,
      finishedOn: undefined,
      getState: () => Promise.resolve("active"),
    } as unknown as BullmqJob);
    const { service, add } = createService([email]);
    await service.onModuleInit();
    try {
      email.queueEvents.emit(event, { jobId: "42", data: 80 }, "2000-3");
      await vi.waitFor(() => {
        expect(add).toHaveBeenCalledWith(
          {
            eventId: "2000-3",
            data: {
              queue: "email",
              jobId: "42",
              name: "send",
              data: { userId: "alice" },
              status: event === "waiting" ? "prioritized" : "active",
              progress: event === "waiting" ? 10 : 80,
              returnValue: null,
              failedReason: null,
              createdAt: 1000,
              startedAt: 1500,
              finishedAt: null,
            },
          },
          expect.any(Object),
        );
      });
    } finally {
      await service.onModuleDestroy();
    }
  },
);

it("logs a failed snapshot submission and continues forwarding later events", async () => {
  const log = vi
    .spyOn(Logger.prototype, "error")
    .mockImplementation(() => undefined);
  const email = source("email");
  const { service, add } = createService([email]);
  add.mockRejectedValueOnce(new Error("Redis submission failed"));
  await service.onModuleInit();
  try {
    email.queueEvents.emit("waiting", { jobId: "1" }, "2000-1");
    await vi.waitFor(() => {
      expect(log).toHaveBeenCalledOnce();
    });
    email.queueEvents.emit("waiting", { jobId: "2" }, "2000-2");
    await vi.waitFor(() => {
      expect(add).toHaveBeenCalledTimes(2);
    });
    expect(add.mock.calls[1][0]).toMatchObject({
      eventId: "2000-2",
      data: { jobId: "2" },
    });
  } finally {
    await service.onModuleDestroy();
  }
});

it("drains source Workers and pending events before stopping the Job Worker", async () => {
  const email = source("email");
  const { service, add, manager } = createService([email]);
  let finishSubmission!: () => void;
  add.mockReturnValue(
    new Promise<void>((resolve) => {
      finishSubmission = resolve;
    }),
  );
  await service.onModuleInit();
  email.queueEvents.emit("waiting", { jobId: "pending" }, "1000-1");
  await vi.waitFor(() => {
    expect(add).toHaveBeenCalledOnce();
  });
  const observer = vi.fn();
  email.queueEvents.on("waiting", observer);
  const closing = service.onModuleDestroy();
  expect(service.onModuleDestroy()).toBe(closing);
  try {
    await vi.waitFor(() => {
      expect(email.queueEvents.listeners("waiting")).toEqual([observer]);
    });
    email.queueEvents.emit("waiting", { jobId: "later" }, "1000-2");
    expect(observer).toHaveBeenCalledOnce();
    expect(email.getJob).toHaveBeenCalledTimes(1);
    expect(manager.stop).toHaveBeenCalledExactlyOnceWith(["email"]);
    finishSubmission();
    await closing;
    expect(manager.stop.mock.calls).toEqual([[["email"]], [["job"]]]);
  } finally {
    finishSubmission();
    await closing;
  }
});

it("detaches history listeners and stops the Job Worker even if a source Worker fails to close", async () => {
  const email = source("email");
  const { service, manager } = createService([email]);
  await service.onModuleInit();
  const failure = new Error("Worker shutdown failed");
  manager.stop.mockRejectedValueOnce(failure);
  await expect(service.onModuleDestroy()).rejects.toMatchObject({
    errors: [failure],
  });
  expect(email.queueEvents.listenerCount("waiting")).toBe(0);
  expect(manager.stop.mock.calls).toEqual([[["email"]], [["job"]]]);
});

it("rejects unsupported ordering from direct service callers", async () => {
  const { service } = createService([]);
  const context = new RequestContext({ type: "http" });
  context.set(User, Object.assign(new User(), { id: "alice" }));
  await expect(
    RequestContext.run(
      () =>
        service.getUserJobConnection({
          first: 10,
          orderBy: { field: "status", direction: OrderDirection.ASC },
        }),
      context,
    ),
  ).rejects.toThrow("Jobs can only be ordered by CREATED_AT.");
});

it("denies system job reads to an administrator without a session", async () => {
  const { service } = createService([]);
  const context = new RequestContext({ type: "http" });
  context.set(
    User,
    Object.assign(new User(), { id: "alice", roles: ["admin"] }),
  );
  await RequestContext.run(async () => {
    await expect(
      service.getSystemJob("00000000-0000-4000-8000-000000000001"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.getSystemJobConnection({ first: 10 }),
    ).rejects.toMatchObject({ status: 403 });
  }, context);
});

it("denies workspace queries when Auth workspace services are disabled", async () => {
  const { service } = createService([], false);
  await expect(service.getWorkspaceJob("ignored")).rejects.toThrow(
    "An authorized current workspace is required.",
  );
  await expect(
    service.getWorkspaceJobConnection({ first: 10 }),
  ).rejects.toThrow("An authorized current workspace is required.");
});
