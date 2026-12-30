import { MikroORM, TransactionContext } from "@mikro-orm/core";
import {
  ApiKey,
  AuthGuard,
  AuthModule,
  Session,
  User,
  Workspace,
  WorkspaceApiKey,
  WorkspaceMember,
} from "@nest-boot/auth";
import {
  jobAuthorizationHeaders,
  JobAuthService,
  RunAsSubmitter,
} from "@nest-boot/auth/queue";
import { DatabaseModule } from "@nest-boot/database";
import { BaseJob, BaseQueue, Job, Queue, QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { NotFoundException } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import { JobEntity, JobHistoryModule, JobService } from "../../src/index.js";
import { SyncJob } from "../../src/jobs/sync.job.js";
import { JobQueue } from "../../src/queues/job.queue.js";
import { MockAuthModule } from "../auth.fixture.js";
import { createRedisFixture } from "../redis.fixture.js";

@Queue("producer")
class ProducerQueue extends BaseQueue {}

@Job(ProducerQueue, "send")
class SendJob extends BaseJob {
  readonly payloadSchema = z.object({});
}

@Job(ProducerQueue, "report")
@RunAsSubmitter()
class ReportJob extends BaseJob {
  readonly payloadSchema = z.strictObject({ report: z.string() });
}

/**
 * @param fixture - Isolated queue and database.
 * @returns Producer with event forwarding enabled but no history worker.
 */
async function createProducer(
  fixture: Awaited<ReturnType<typeof createRedisFixture>>,
) {
  return await Test.createTestingModule({
    imports: [
      JobHistoryModule.forFeature([ReportJob, SendJob]),
      DatabaseModule.forRoot(fixture.databaseOptions),
    ],
    providers: [
      {
        provide: ProducerQueue,
        useFactory: () => new ProducerQueue(fixture.options),
      },
      SendJob,
      ReportJob,
      {
        provide: JobAuthService,
        useValue: {
          select: jobAuthorizationHeaders,
          capture: () => {
            const user = RequestContext.get(User);
            const key = RequestContext.get(ApiKey);
            return {
              ...(key && { "auth-api-key-id": key.id }),
              ...(user && { "auth-user-id": user.id }),
              "auth-workspace-id": "team",
              "auth-workspace-member-id": (user?.id ?? "service") + "-member",
            };
          },
        },
      },
    ],
  })
    .overrideModule(AuthModule)
    .useModule(MockAuthModule)
    .overrideGuard(AuthGuard)
    .useValue({ canActivate: () => true })
    .overrideProvider(JobQueue)
    .useFactory({ factory: () => new JobQueue(fixture.options) })
    .compile();
}

it("forwards new events in producer-only applications without replaying retained history", async () => {
  const fixture = await createRedisFixture();
  let app: TestingModule | undefined;
  try {
    app = await createProducer(fixture);
    const historical = await app.get(SendJob).add({});
    await app.init();
    const source = app.get(ProducerQueue);
    // Observe a real event before submitting work: connection readiness alone
    // does not guarantee that BullMQ has issued its first blocking stream read.
    const resumed = vi.fn();
    source.queueEvents.on("resumed", resumed);
    try {
      await vi.waitFor(async () => {
        await source.pause();
        await source.resume();
        expect(resumed).toHaveBeenCalled();
      });
    } finally {
      source.queueEvents.off("resumed", resumed);
    }
    const fresh = await app.get(SendJob).add({});
    const sync = app.get(JobQueue);
    const { payloadSchema } = app.get(SyncJob);
    await vi.waitFor(async () => {
      const snapshots = (await sync.getJobs("waiting")).filter(
        (job) => job.name === "sync",
      );
      const ids = snapshots.map(
        (job) => payloadSchema.parse(job.data.payload).snapshot.jobId,
      );
      expect(ids).toContain(fresh.id);
      expect(ids).not.toContain(historical.id);
    });
    expect(sync.queueEvents).toBeDefined();
    expect(await app.get(QueueManager).start(["job"])).toEqual(["job"]);
    const em = app.get(MikroORM).em;
    await vi.waitFor(async () => {
      expect(
        await em
          .fork()
          .findOne(JobEntity, { queue: "producer", jobId: fresh.id }),
      ).toMatchObject({ status: "waiting" });
    });
    expect(
      await em
        .fork()
        .findOne(JobEntity, { queue: "producer", jobId: historical.id }),
    ).toBeNull();
    expect(await fresh.getState()).toBe("waiting");
    expect(await historical.getState()).toBe("waiting");
  } finally {
    await app?.close();
    await fixture.close();
  }
});

it("requires an admin session for a system receipt and rejects a duplicate of another job type", async () => {
  const fixture = await createRedisFixture();
  const app = await createProducer(fixture);
  try {
    await app.init();
    const history = app.get(JobService);
    const em = app.get(MikroORM).em;
    const jobId = "shared-id";
    const original = await app.get(SendJob).add({}, { jobId });
    await RequestContext.run(
      () =>
        TransactionContext.create(em.fork(), async () => {
          const user = Object.assign(new User(), {
            id: "alice",
            roles: ["admin"],
          });
          RequestContext.set(User, user);
          await expect(history.getJob(original)).resolves.toBeNull();
          RequestContext.set(Session, new Session());
          RequestContext.set(
            Workspace,
            Object.assign(new Workspace(), { id: "team" }),
          );
          RequestContext.set(
            WorkspaceMember,
            Object.assign(new WorkspaceMember(), { id: "alice-member" }),
          );
          const duplicate = await app
            .get(ReportJob)
            .add({ report: "ignored" }, { jobId });
          await expect(history.getJob(duplicate)).resolves.toBeNull();
          await expect(history.getJobOrThrow(original)).resolves.toMatchObject({
            name: "send",
            jobId,
            payload: {},
          });
        }),
      { type: "http" },
    );
  } finally {
    await app.close();
    await fixture.close();
  }
});

it.each([{ jobId: "same-id" }, { deduplication: { id: "same-key" } }])(
  "keeps the retained job's owner when a duplicate is queried first with %j",
  async (options) => {
    const fixture = await createRedisFixture();
    let app: TestingModule | undefined;
    try {
      app = await createProducer(fixture);
      await app.init();
      const reports = app.get(ReportJob);
      const history = app.get(JobService);
      const em = app.get(MikroORM).em;
      const asUser = <T>(id: string, work: () => Promise<T>) =>
        RequestContext.run(
          () => {
            RequestContext.set(User, Object.assign(new User(), { id }));
            RequestContext.set(
              Workspace,
              Object.assign(new Workspace(), { id: "team" }),
            );
            RequestContext.set(
              WorkspaceMember,
              Object.assign(new WorkspaceMember(), { id: id + "-member" }),
            );
            return TransactionContext.create(em.fork(), work);
          },
          { type: "http" },
        );
      const submit = (id: string, report: string) =>
        asUser(id, () => {
          RequestContext.setLanguage(report === "accepted" ? "fr" : "en");
          return reports.add({ report }, options);
        });
      const original = await submit("alice", "accepted");
      const duplicate = await submit("bob", "ignored");
      assert.isDefined(original.id);
      expect(duplicate.id).toBe(original.id);
      expect((await reports.queue.getJob(original.id))?.data.payload).toEqual({
        report: "accepted",
      });

      // The history worker has not run. Bob cannot create a row from the ignored input.
      const key = { queue: "producer", jobId: original.id };
      expect(await asUser("bob", () => history.getJob(duplicate))).toBeNull();
      expect(await asUser("bob", () => history.getJob(original))).toBeNull();
      expect(await em.fork().findOne(JobEntity, key)).toBeNull();

      const retry = await submit("alice", "also ignored");
      const row = await asUser("alice", () => history.getJobOrThrow(retry));
      expect(row).toMatchObject({
        payload: { report: "accepted" },
        headers: {
          language: original.data.headers.language,
          timezone: original.data.headers.timezone,
          "auth-user-id": "alice",
          "auth-workspace-id": "team",
          "auth-workspace-member-id": "alice-member",
        },
      });
      expect((await asUser("alice", () => history.getJob(row.id)))?.id).toBe(
        row.id,
      );
      await expect(
        asUser("bob", () => history.getJobOrThrow(row.id)),
      ).rejects.toThrow(NotFoundException);

      await original.remove();
      const read = vi.spyOn(reports.queue, "getJob");
      expect((await asUser("alice", () => history.getJob(original)))?.id).toBe(
        row.id,
      );
      expect(read).not.toHaveBeenCalled();
      await expect(
        asUser("bob", () => history.getJobOrThrow(duplicate)),
      ).rejects.toThrow(NotFoundException);
    } finally {
      await app?.close();
      await fixture.close();
    }
  },
);

it("binds a service account's receipt to its member and API key without a user ID", async () => {
  const fixture = await createRedisFixture();
  let app: TestingModule | undefined;
  try {
    app = await createProducer(fixture);
    await app.init();
    const reports = app.get(ReportJob);
    const history = app.get(JobService);
    const em = app.get(MikroORM).em;
    await RequestContext.run(
      async () => {
        RequestContext.set(
          ApiKey,
          Object.assign(new WorkspaceApiKey(), { id: "key" }),
        );
        const job = await reports.add({ report: "service" });
        const read = () =>
          TransactionContext.create(em.fork(), () => history.getJob(job));
        RequestContext.set(
          Workspace,
          Object.assign(new Workspace(), { id: "team" }),
        );
        RequestContext.set(
          WorkspaceMember,
          Object.assign(new WorkspaceMember(), { id: "other-member" }),
        );
        expect(await read()).toBeNull();
        RequestContext.set(
          WorkspaceMember,
          Object.assign(new WorkspaceMember(), { id: "service-member" }),
        );
        const row = await read();
        assert.isNotNull(row);
        expect(row.headers).toMatchObject({
          "auth-workspace-id": "team",
          "auth-workspace-member-id": "service-member",
          "auth-api-key-id": "key",
        });
        RequestContext.set(
          ApiKey,
          Object.assign(new WorkspaceApiKey(), { id: "other" }),
        );
        expect(await read()).toBeNull();
      },
      { type: "http" },
    );
  } finally {
    await app?.close();
    await fixture.close();
  }
});
