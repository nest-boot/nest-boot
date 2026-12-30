import { EntityManager, MikroORM } from "@mikro-orm/core";
import { AuthGuard, AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import {
  BaseJob,
  BaseQueue,
  Job,
  JOB_REF,
  type JobContext,
  Processor,
  Queue,
  QueueManager,
} from "@nest-boot/queue";
import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import type { INestApplication } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { z } from "zod";

import { JobEntity, JobHistoryModule, JobStatus } from "../../src/index.js";
import { CleanupJob } from "../../src/jobs/cleanup.job.js";
import { SyncJob } from "../../src/jobs/sync.job.js";
import { SyncProcessor } from "../../src/processors/sync.processor.js";
import { JobQueue } from "../../src/queues/job.queue.js";
import { MockAuthModule } from "../auth.fixture.js";
import { createRedisFixture } from "../redis.fixture.js";

@Queue("reports")
class ReportsQueue extends BaseQueue {}

@Job(ReportsQueue, "report")
class ReportJob extends BaseJob {
  readonly payloadSchema = z.object({
    userId: z.string().optional(),
    fail: z.boolean().optional(),
  });
  readonly resultSchema = z.object({ saved: z.boolean() });
}
@Processor(ReportJob)
class ReportProcessor {
  async process(job: JobContext<typeof ReportJob>) {
    await job.updateProgress(80);
    if (job.payload.fail) {
      throw new Error("expected failure");
    }
    return { saved: true };
  }
}

describe("Redis QueueEvents and Job history", () => {
  let redis: Awaited<ReturnType<typeof createRedisFixture>>;
  let app: INestApplication;
  let producer: TestingModule;
  let orm: MikroORM;
  beforeAll(async () => {
    redis = await createRedisFixture();
    const options = redis.options;
    const module = await Test.createTestingModule({
      imports: [
        RequestContextModule,
        JobHistoryModule,
        DatabaseModule.forRoot({
          ...redis.databaseOptions,
          session: () =>
            RequestContext.get<Pick<JobContext, "queueName">>(JOB_REF)
              ?.queueName === "job"
              ? { role: "authenticated" }
              : undefined,
        }),
      ],
      providers: [
        { provide: ReportsQueue, useFactory: () => new ReportsQueue(options) },
        ReportJob,
        ReportProcessor,
      ],
    })
      .overrideModule(AuthModule)
      .useModule(MockAuthModule)
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(JobQueue)
      .useFactory({ factory: () => new JobQueue(redis.options) })
      .compile();
    app = module.createNestApplication();
    app.useLogger(false);
    orm = app.get(MikroORM);
    await app.init();
    producer = await Test.createTestingModule({
      imports: [
        DatabaseModule.forRoot({
          ...redis.databaseOptions,
          session: () =>
            RequestContext.get<Pick<JobContext, "queueName">>(JOB_REF)
              ?.queueName === "job"
              ? { role: "authenticated" }
              : undefined,
        }),
        JobHistoryModule,
      ],
      providers: [
        { provide: ReportsQueue, useFactory: () => new ReportsQueue(options) },
        ReportJob,
      ],
    })
      .overrideModule(AuthModule)
      .useModule(MockAuthModule)
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(JobQueue)
      .useFactory({ factory: () => new JobQueue(redis.options) })
      .compile();
    await producer.init();
    await app.get(QueueManager).start();
  });
  afterAll(async () => {
    await producer?.close();
    await app?.close();
    await redis?.close();
  });

  const snapshot = (jobId: string, name: string) => ({
    queue: "reports",
    jobId,
    name,
    status: JobStatus.WAITING,
    createdAt: 1000,
  });
  it("persists job history when the worker starts with a restricted database role", async () => {
    const queue = app.get(JobQueue);
    const processor = app.get(SyncProcessor);
    expect(queue.opts).toMatchObject({
      ...redis.options,
      defaultJobOptions: {
        attempts: 20,
        backoff: { type: "exponential", delay: 1000 },
      },
    });
    const contexts: unknown[] = [];
    const process = processor.process.bind(processor);
    const observed = vi
      .spyOn(processor, "process")
      .mockImplementation(async (job) => {
        contexts.push({
          type: RequestContext.current().type,
          jobId: RequestContext.get<Pick<JobContext, "id">>(JOB_REF)?.id,
          role: RequestContext.get(EntityManager)?.getSessionContext()?.role,
        });
        await process(job);
      });
    try {
      const job = await app.get(SyncJob).add({
        eventId: "1000-1",
        snapshot: snapshot("standard", "standard"),
      });
      await vi.waitFor(async () => {
        expect(
          await orm.em.fork().count(JobEntity, { jobId: "standard" }),
        ).toBe(1);
      });
      expect(contexts).toContainEqual({
        type: "queue",
        jobId: job.id,
        role: "authenticated",
      });
    } finally {
      observed.mockRestore();
    }
  });
  it("deduplicates the same source events received by producer and Worker applications", async () => {
    const source = producer.get(ReportsQueue);
    const sync = app.get(JobQueue);
    const waiting = vi.fn<(event: { jobId: string }, id: string) => void>();
    const deduplicated = vi.fn();
    source.queueEvents.on("waiting", waiting);
    sync.queueEvents.on("deduplicated", deduplicated);
    try {
      const job = await producer.get(ReportJob).add({ userId: "alice" });
      await vi.waitFor(async () => {
        const row = await orm.em
          .fork()
          .findOne(JobEntity, { queue: source.name, jobId: job.id });
        expect(row).toMatchObject({
          status: JobStatus.COMPLETED,
          payload: { userId: "alice" },
          returnValue: { saved: true },
          createdAt: new Date(job.timestamp),
          startedAt: expect.any(Date),
          finishedAt: expect.any(Date),
        });
        expect(row?.headers).toEqual(job.data.headers);
        const event = waiting.mock.calls.find(
          ([args]) => args.jobId === job.id,
        );
        assert.isDefined(event);
        expect(deduplicated).toHaveBeenCalledWith(
          expect.objectContaining({
            deduplicationId: JSON.stringify([source.qualifiedName, event[1]]),
          }),
          expect.any(String),
        );
      });
      expect(await orm.em.fork().count(JobEntity, { queue: "job" })).toBe(0);
    } finally {
      source.queueEvents.off("waiting", waiting);
      sync.queueEvents.off("deduplicated", deduplicated);
    }
  });
  it("retries failed Job history writes and eventually persists the completed job", async () => {
    const processor = app.get(SyncProcessor);
    const process = processor.process.bind(processor);
    let failedId: string | undefined;
    const retry = vi
      .spyOn(processor, "process")
      .mockImplementation(async (job) => {
        if (
          job.payload.snapshot.jobId === "retry-source" &&
          failedId === undefined
        ) {
          failedId = job.id;
          throw new Error("temporary history database outage");
        }
        await process(job);
      });
    try {
      const job = await producer
        .get(ReportJob)
        .add({}, { jobId: "retry-source" });
      await vi.waitFor(
        async () => {
          expect(
            await orm.em
              .fork()
              .findOne(JobEntity, { queue: "reports", jobId: job.id }),
          ).toMatchObject({ status: JobStatus.COMPLETED });
          expect(failedId).toBeDefined();
          expect(
            retry.mock.calls.filter(([attempt]) => attempt.id === failedId)
              .length,
          ).toBeGreaterThanOrEqual(2);
        },
        { timeout: 12000 },
      );
    } finally {
      retry.mockRestore();
    }
  }, 15000);
  it("synchronizes Redis prioritized state", async () => {
    const queue = app.get(ReportsQueue);
    await queue.pause();
    try {
      const job = await producer.get(ReportJob).add({}, { priority: 7 });
      await vi.waitFor(async () => {
        expect(
          (await orm.em.fork().findOne(JobEntity, { jobId: job.id }))?.status,
        ).toBe(JobStatus.PRIORITIZED);
      });
    } finally {
      await queue.resume();
    }
  });
  it("registers one daily cleanup scheduler across application replicas", async () => {
    expect(await app.get(JobQueue).getJobSchedulerIds()).toEqual(["cleanup"]);
  });

  it("consumes cleanup with an independent database context and removes stale active jobs", async () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const rows = [
      {
        jobId: "cleanup-expired",
        status: JobStatus.COMPLETED,
        lastEventMs: BigInt(now - 31 * day),
      },
      {
        jobId: "cleanup-failed",
        status: JobStatus.FAILED,
        lastEventMs: BigInt(now - 31 * day),
      },
      {
        jobId: "cleanup-recent",
        status: JobStatus.COMPLETED,
        lastEventMs: BigInt(now - day),
      },
      {
        jobId: "cleanup-stale-active",
        status: JobStatus.ACTIVE,
        lastEventMs: 0n,
      },
      {
        jobId: "cleanup-active",
        status: JobStatus.ACTIVE,
        lastEventMs: BigInt(now),
      },
    ];
    await orm.em.fork().upsertMany(
      JobEntity,
      rows.map((row) => ({
        queue: "retention-test",
        name: "report",
        payload: null,
        headers: null,
        createdAt: new Date(now - 60 * day),
        ...row,
      })),
    );
    const job = await app.get(CleanupJob).add({});
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("unknown");
      expect(
        await orm.em.fork().count(JobEntity, {
          queue: "retention-test",
          jobId: {
            $in: ["cleanup-expired", "cleanup-failed", "cleanup-stale-active"],
          },
        }),
      ).toBe(0);
    });
    const retained = await orm.em
      .fork()
      .find(JobEntity, { queue: "retention-test" });
    expect(retained.map((row) => row.jobId).sort()).toEqual([
      "cleanup-active",
      "cleanup-recent",
    ]);
  });

  it("preserves terminal event results when the original job is already removed", async () => {
    const source = producer.get(ReportsQueue);
    const job = await producer
      .get(ReportJob)
      .add({}, { removeOnComplete: true });
    assert.isDefined(job.id);
    const id = job.id;
    await vi.waitFor(async () => {
      expect(await source.getJob(id)).toBeUndefined();
      const row = await orm.em
        .fork()
        .findOne(JobEntity, { queue: source.name, jobId: id });
      expect(row?.status).toBe(JobStatus.COMPLETED);
      expect(row?.returnValue).toEqual({ saved: true });
    });
  });
  it("persists waiting jobs while the business queue is paused", async () => {
    const queue = app.get(ReportsQueue);
    await queue.pause();
    try {
      const job = await producer.get(ReportJob).add({});
      await vi.waitFor(async () => {
        expect(
          (await orm.em.fork().findOne(JobEntity, { jobId: job.id }))?.status,
        ).toBe(JobStatus.WAITING);
      });
      expect(await job.getState()).toBe("waiting");
    } finally {
      await queue.resume();
    }
  });
});
