import { Injectable, type ModuleMetadata, Scope } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import {
  BaseJob,
  BaseQueue,
  Job,
  Processor,
  Queue,
  QueueManager,
  QueueModule,
} from "./index.js";

const { workers, readiness } = vi.hoisted(() => ({
  workers: [] as any[],
  readiness: vi.fn(),
}));

vi.mock("bullmq", async (original) => {
  const actual = await original<typeof import("bullmq")>();
  const { EventEmitter } = await import("node:events");
  class Transport extends EventEmitter {
    close = vi.fn().mockResolvedValue(undefined);
    run = vi.fn().mockResolvedValue(undefined);
    waitUntilReady = readiness;
    constructor(
      readonly name: string,
      readonly opts: object,
    ) {
      super();
    }
  }
  class Worker extends Transport {
    constructor(name: string, _processor: unknown, opts: object) {
      super(name, opts);
      workers.push(this);
    }
  }
  return {
    ...actual,
    Queue: Transport,
    QueueEvents: Transport,
    Worker,
  };
});

/**
 * Creates a quiet testing module for queue manager unit tests.
 * @param metadata - Module metadata under test.
 * @returns Configured testing module builder.
 */
function createTestingModule(metadata: ModuleMetadata) {
  return Test.createTestingModule(metadata).setLogger({
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  });
}

@Queue("email")
class EmailQueue extends BaseQueue {
  constructor() {
    super({ concurrency: 4 });
  }
}

@Job(EmailQueue, "send")
class EmailSendJob extends BaseJob {
  readonly payloadSchema = z.object({});
}

@Queue("reports")
class ReportsQueue extends BaseQueue {}

@Job(ReportsQueue, "send")
class ReportSendJob extends BaseJob {
  readonly payloadSchema = z.object({});
}

@Processor(EmailSendJob)
class EmailSendProcessor {
  async process() {
    await Promise.resolve();
  }
}

@Processor(ReportSendJob)
class ReportSendProcessor extends EmailSendProcessor {}

@Queue("job")
class JobQueue extends BaseQueue {}

@Job(JobQueue, "sync")
class SyncJob extends BaseJob {
  readonly payloadSchema = z.object({});
}

@Processor(SyncJob)
class SyncProcessor {
  async process() {
    await Promise.resolve();
  }
}

/**
 * @param withSyncProcessor - Include another consumer named job.
 * @returns Initialized application with declared queues.
 */
async function createApp(withSyncProcessor = false) {
  const app = await createTestingModule({
    imports: [QueueModule],
    providers: [
      EmailSendJob,
      EmailQueue,
      ReportSendJob,
      ReportsQueue,
      EmailSendProcessor,
      ReportSendProcessor,
      ...(withSyncProcessor ? [SyncJob, JobQueue, SyncProcessor] : []),
    ],
  }).compile();
  await app.init();
  return app;
}

beforeEach(() => {
  workers.length = 0;
  readiness.mockReset().mockResolvedValue(undefined);
});

it("does not create workers when an application starts", async () => {
  const app = await createApp();
  try {
    expect(workers).toEqual([]);
    expect(() => app.get(EmailQueue).worker).toThrow("not initialized");
  } finally {
    await app.close();
  }
});

it("starts only selected consumers", async () => {
  const app = await createApp();
  try {
    expect(await app.get(QueueManager).start(["email", "email"])).toEqual([
      "email",
    ]);
    expect(workers.map((w) => w.name)).toEqual(["email"]);
    expect(workers[0].opts).toMatchObject({ autorun: false, concurrency: 4 });
    expect(workers[0].run).toHaveBeenCalledOnce();
    expect(app.get(EmailQueue).worker).toBe(workers[0]);
    expect(() => app.get(ReportsQueue).worker).toThrow("not initialized");
    await expect(app.get(QueueManager).start()).rejects.toThrow(
      "already been started",
    );
  } finally {
    await app.close();
  }
  expect(workers[0].close).toHaveBeenCalledOnce();
});

it("rejects unknown queues before creating transports and permits a corrected selection", async () => {
  const app = await createApp();
  try {
    await expect(
      app.get(QueueManager).start(["email", "typo"]),
    ).rejects.toThrow('Unknown queue "typo"');
    expect(workers).toEqual([]);
    await app.get(QueueManager).start();
    expect(workers.map((w) => w.name)).toEqual(["email", "reports"]);
  } finally {
    await app.close();
  }
});

it.each([
  { selection: ["producer"], expected: [] },
  { selection: ["email", "producer"], expected: ["email"] },
  { selection: [], expected: ["email", "job"] },
])(
  "filters registered consumers by queue name: $selection",
  async ({ selection, expected }) => {
    @Queue("producer")
    class ProducerQueue extends BaseQueue {}
    @Job(ProducerQueue)
    class OutboundJob extends BaseJob {
      readonly payloadSchema = z.object({});
    }
    const app = await createTestingModule({
      imports: [QueueModule],
      providers: [
        EmailSendJob,
        EmailQueue,
        EmailSendProcessor,
        ProducerQueue,
        OutboundJob,
        SyncJob,
        JobQueue,
        SyncProcessor,
      ],
    }).compile();
    try {
      await app.init();
      const manager = app.get(QueueManager);
      expect((await manager.start(selection)).sort()).toEqual(expected);
      expect(workers.map((worker) => worker.name).sort()).toEqual(expected);
      if (!expected.length) {
        // An empty match must not mark consumers as started.
        expect(await manager.start(["email"])).toEqual(["email"]);
      }
    } finally {
      await app.close();
    }
  },
);

it("waits for every transport to become ready before running consumers", async () => {
  const app = await createApp();
  let finishEmail!: () => void;
  let finishReports!: () => void;
  readiness.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finishEmail = resolve;
    }),
  );
  readiness.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finishReports = resolve;
    }),
  );
  try {
    const starting = app.get(QueueManager).start();
    await vi.waitFor(() => {
      expect(finishEmail).toBeTypeOf("function");
    });
    for (const transport of workers) {
      expect(transport.run).not.toHaveBeenCalled();
    }
    finishEmail();
    await vi.waitFor(() => {
      expect(finishReports).toBeTypeOf("function");
    });
    for (const transport of workers) {
      expect(transport.run).not.toHaveBeenCalled();
    }
    finishReports();
    await starting;
    for (const transport of workers) {
      expect(transport.run).toHaveBeenCalledOnce();
    }
  } finally {
    await app.close();
  }
});

it("closes all partially created transports when readiness fails", async () => {
  const app = await createApp();
  readiness.mockRejectedValue(new Error("Redis unavailable"));
  try {
    await expect(app.get(QueueManager).start()).rejects.toThrow(
      "Redis unavailable",
    );
    expect(workers.every((w) => w.run.mock.calls.length === 0)).toBe(true);
  } finally {
    await app.close();
  }
  for (const transport of workers) {
    expect(transport.close).toHaveBeenCalledOnce();
  }
});

it("closes the application while readiness is pending and never starts consumers", async () => {
  const app = await createApp();
  readiness.mockImplementation(() => new Promise<void>(() => undefined));
  const manager = app.get(QueueManager);
  const starting = manager.start(["email"]);
  await vi.waitFor(() => {
    expect(readiness).toHaveBeenCalled();
  });
  await app.close();
  await expect(starting).resolves.toEqual([]);
  expect(workers[0].run).not.toHaveBeenCalled();
  expect(workers[0].close).toHaveBeenCalledExactlyOnceWith(true);
  await expect(manager.start()).rejects.toThrow("shutting down");
});

it("notifies the foreground command when a worker loop fails", async () => {
  const app = await createApp();
  const failure = new Error("fatal consumer loop failure");
  try {
    const manager = app.get(QueueManager);
    const stopped = expect(manager.waitForStop()).rejects.toBe(failure);
    const starting = manager.start(["email"]);
    workers[0].run.mockRejectedValue(failure);
    await starting;
    await stopped;
  } finally {
    await app.close();
  }
  expect(workers[0].close).toHaveBeenCalledOnce();
});

it("closes every Worker and reader even when a Worker close fails", async () => {
  const app = await createApp(true);
  const failure = new Error("Cannot close Worker");
  const manager = app.get(QueueManager);
  await manager.start();
  workers[0].close.mockRejectedValueOnce(failure);
  await expect(manager.beforeApplicationShutdown()).rejects.toBe(failure);
  for (const worker of workers) {
    expect(worker.close).toHaveBeenCalledOnce();
  }
  expect(() => app.get(EmailQueue).worker).toThrow("not initialized");
  expect(() => app.get(EmailQueue).queueEvents).toThrow("not initialized");
  await app.close().catch(() => undefined);
});

it("drains only selected Workers and leaves other consumers and readers running", async () => {
  const app = await createApp();
  try {
    const manager = app.get(QueueManager);
    await manager.start();
    await manager.stop(["email"]);
    expect(workers[0].close).toHaveBeenCalledOnce();
    expect(workers[1].close).not.toHaveBeenCalled();
    expect(() => app.get(EmailQueue).worker).toThrow("not initialized");
    const closeEvents = vi.spyOn(app.get(EmailQueue).queueEvents, "close");
    expect(closeEvents).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
  expect(workers[0].close).toHaveBeenCalledOnce();
  expect(workers[1].close).toHaveBeenCalledOnce();
});

describe("Nest processor registration", () => {
  it.each(["useClass", "useExisting"] as const)(
    "binds the processor to the registered job token with %s",
    async (registration) => {
      class CustomEmailSendJob extends EmailSendJob {}
      const module = await createTestingModule({
        imports: [QueueModule],
        providers: [
          EmailQueue,
          EmailSendProcessor,
          ...(registration === "useClass"
            ? [{ provide: EmailSendJob, useClass: CustomEmailSendJob }]
            : [
                CustomEmailSendJob,
                { provide: EmailSendJob, useExisting: CustomEmailSendJob },
              ]),
        ],
      }).compile();
      try {
        await module.init();
        expect(module.get(EmailSendJob)).toBeInstanceOf(CustomEmailSendJob);
        expect(module.get(EmailSendJob).name).toBe("send");
        expect(await module.get(QueueManager).start()).toEqual(["email"]);
      } finally {
        await module.close();
      }
    },
  );

  it("rejects a missing declared job before any workers start", async () => {
    const module = await createTestingModule({
      imports: [QueueModule],
      providers: [EmailSendProcessor],
    }).compile();
    try {
      await expect(module.init()).rejects.toThrow(
        /requires.*EmailSendJob.*providers/,
      );
      expect(workers.map((worker) => worker.name)).toEqual([]);
    } finally {
      await module.close().catch(() => undefined);
    }
  });

  it.each([
    { async: true, provider: "class" },
    { async: false, provider: "factory" },
    { async: true, provider: "value" },
  ] as const)(
    "starts a registered consumer once (async=$async, provider=$provider)",
    async ({ async, provider }) => {
      class InheritedEmailSendProcessor extends EmailSendProcessor {}
      const queue = new EmailQueue();
      const module = await createTestingModule({
        imports: [QueueModule],
        providers: [
          EmailSendJob,
          provider === "value"
            ? { provide: EmailQueue, useValue: queue }
            : async
              ? {
                  provide: EmailQueue,
                  inject: [ModuleRef],
                  useFactory: async (moduleRef: ModuleRef) =>
                    await moduleRef.create(EmailQueue),
                }
              : EmailQueue,
          provider === "factory"
            ? {
                provide: InheritedEmailSendProcessor,
                useFactory: () => new InheritedEmailSendProcessor(),
              }
            : provider === "value"
              ? {
                  provide: InheritedEmailSendProcessor,
                  useValue: new InheritedEmailSendProcessor(),
                }
              : InheritedEmailSendProcessor,
        ],
      }).compile();
      try {
        await module.init();
        await module.get(QueueManager).start();
        expect(workers.map((worker) => worker.name)).toEqual(["email"]);
      } finally {
        await module.close();
      }
    },
  );
});

it.each(["request", "transient", "bubbled", "factory"] as const)(
  "rejects non-singleton processors before creating transports: %s",
  async (mode) => {
    @Queue("invalid")
    class TaskQueue extends BaseQueue {}

    @Job(TaskQueue, "task")
    class TaskJob extends BaseJob {
      readonly payloadSchema = z.object({});
      readonly resultSchema = z.unknown();
    }
    @Injectable({ scope: mode === "bubbled" ? Scope.REQUEST : Scope.DEFAULT })
    class Dependency {}
    @Processor(TaskJob)
    class TaskProcessor {
      constructor(readonly dependency: Dependency) {}
      async process() {
        await Promise.resolve();
      }
    }
    const app = await createTestingModule({
      imports: [QueueModule],
      providers: [
        TaskJob,
        TaskQueue,
        Dependency,
        mode === "factory"
          ? {
              provide: TaskProcessor,
              scope: Scope.REQUEST,
              useFactory: () => new TaskProcessor(new Dependency()),
            }
          : {
              provide: TaskProcessor,
              useClass: TaskProcessor,
              scope:
                mode === "request"
                  ? Scope.REQUEST
                  : mode === "transient"
                    ? Scope.TRANSIENT
                    : Scope.DEFAULT,
            },
      ],
    }).compile();
    try {
      await expect(app.init()).rejects.toThrow("singleton Processor");
      expect(workers).toHaveLength(0);
    } finally {
      await app.close().catch(() => undefined);
    }
  },
);

it("rejects request-scoped queues before starting workers", async () => {
  @Queue("invalid")
  class TaskQueue extends BaseQueue {}

  const app = await createTestingModule({
    imports: [QueueModule],
    providers: [
      { provide: TaskQueue, useClass: TaskQueue, scope: Scope.REQUEST },
    ],
  }).compile();
  try {
    await expect(app.init()).rejects.toThrow("singleton BaseQueue");
    expect(workers).toHaveLength(0);
  } finally {
    await app.close().catch(() => undefined);
  }
});
