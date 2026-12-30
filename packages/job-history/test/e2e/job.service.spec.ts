import { MikroORM, TransactionContext } from "@mikro-orm/core";
import { AuthGuard, AuthModule, User } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { BaseJob, BaseQueue, Job, Queue, QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ConflictException, NotFoundException } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import { Queue as BullmqQueue } from "bullmq";
import { z } from "zod";

import { JobEntity, JobHistoryModule, JobService } from "../../src/index.js";
import { JobQueue } from "../../src/queues/job.queue.js";
import { MockAuthModule } from "../auth.fixture.js";
import { createRedisFixture } from "../redis.fixture.js";

@Queue("producer")
class ProducerQueue extends BaseQueue {}

@Job(ProducerQueue, "send")
class SendJob extends BaseJob {
  readonly dataSchema = z.object({});
}

@Job(ProducerQueue, "report")
class ReportJob extends BaseJob {
  override readonly authorization = {
    capture: () => ({
      userId: RequestContext.get(User)?.id,
      workspaceId: "team",
      workspaceMemberId:
        (RequestContext.get(User)?.id ?? "service") + "-member",
      permissions: [],
    }),
    restore: vi.fn(),
  };
  readonly dataSchema = z.strictObject({ report: z.string() });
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
      JobHistoryModule,
      DatabaseModule.forRoot(fixture.databaseOptions),
    ],
    providers: [
      {
        provide: ProducerQueue,
        useFactory: () => new ProducerQueue(fixture.options),
      },
      SendJob,
      ReportJob,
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
  const raw = new BullmqQueue("producer", fixture.options);
  let app: TestingModule | undefined;
  try {
    const historical = await raw.add("send", {});
    app = await createProducer(fixture);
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
    await vi.waitFor(async () => {
      const snapshots = (await sync.getJobs("waiting")).filter(
        (job) => job.name === "sync",
      );
      expect(snapshots.map((job) => job.data.data.jobId)).toContain(fresh.id);
      expect(snapshots.map((job) => job.data.data.jobId)).not.toContain(
        historical.id,
      );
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
    await raw.close();
    await fixture.close();
  }
});

it.each([{ jobId: "same-id" }, { deduplication: { id: "same-key" } }])(
  "keeps the accepted job's owner when a duplicate registers first with %j",
  async (options) => {
    const fixture = await createRedisFixture();
    let app: TestingModule | undefined;
    try {
      app = await createProducer(fixture);
      await app.init();
      const reports = app.get(ReportJob);
      const history = app.get(JobService);
      const em = app.get(MikroORM).em;
      const submit = (id: string, report: string) =>
        RequestContext.run(
          () => {
            RequestContext.set(User, Object.assign(new User(), { id }));
            return reports.add({ report }, options);
          },
          { type: "http" },
        );
      const original = await submit("alice", "accepted");
      const duplicate = await submit("bob", "ignored");
      assert.isDefined(original.id);
      expect(duplicate.id).toBe(original.id);
      expect((await reports.queue.getJob(original.id))?.data).toEqual({
        report: "accepted",
      });

      // Hold back both Alice's register call and the history worker until Bob finishes.
      const register = (job: typeof original) =>
        TransactionContext.create(em.fork(), () => history.register(job));
      const key = { queue: "producer", jobId: original.id };
      await expect(register(duplicate)).rejects.toThrow(ConflictException);
      expect(await em.fork().findOne(JobEntity, key)).toBeNull();

      // A retry by the same owner must register the retained payload.
      const retry = await submit("alice", "also ignored");
      const registered = await register(retry);
      expect(registered.data).toEqual({
        report: "accepted",
        __REQUEST_CONTEXT__: {
          auth: {
            userId: "alice",
            workspaceId: "team",
            workspaceMemberId: "alice-member",
          },
        },
      });
      expect((await register(original)).id).toBe(registered.id);

      await original.remove();
      expect((await register(original)).id).toBe(registered.id);
      await expect(register(duplicate)).rejects.toThrow(NotFoundException);
    } finally {
      await app?.close();
      await fixture.close();
    }
  },
);

it("registers a workspace service account without a user ID", async () => {
  const fixture = await createRedisFixture();
  let app: TestingModule | undefined;
  try {
    app = await createProducer(fixture);
    await app.init();
    const reports = app.get(ReportJob);
    const history = app.get(JobService);
    const em = app.get(MikroORM).em;
    const job = await RequestContext.run(
      () => reports.add({ report: "service" }),
      { type: "http" },
    );
    const row = await TransactionContext.create(em.fork(), () =>
      history.register(job),
    );
    expect(row.data.__REQUEST_CONTEXT__).toEqual({
      auth: { workspaceId: "team", workspaceMemberId: "service-member" },
    });
  } finally {
    await app?.close();
    await fixture.close();
  }
});
