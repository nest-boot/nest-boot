import { MikroORM as CoreMikroORM, TransactionContext } from "@mikro-orm/core";
import type { MikroORM as SqlMikroORM } from "@mikro-orm/sql";
import { DatabaseModule } from "@nest-boot/database";
import { type JobContext } from "@nest-boot/queue";
import { Test, type TestingModule } from "@nestjs/testing";

import { JobEntity, JobStatus } from "../../src/index.js";
import type { SyncJob } from "../../src/jobs/sync.job.js";
import { CleanupProcessor } from "../../src/processors/cleanup.processor.js";
import { SyncProcessor } from "../../src/processors/sync.processor.js";
import { JobRepository } from "../../src/repositories/job.repository.js";
import { JobHistoryService } from "../../src/services/job-history.service.js";
import { createPostgresFixture } from "../postgres.fixture.js";

describe("Job history persistence in PostgreSQL", () => {
  let fixture: Awaited<ReturnType<typeof createPostgresFixture>> | undefined;
  let moduleRef: TestingModule | undefined;
  let orm: SqlMikroORM;
  let processor: SyncProcessor;
  let cleanup: CleanupProcessor;
  beforeAll(async () => {
    fixture = await createPostgresFixture();
    try {
      moduleRef = await Test.createTestingModule({
        imports: [
          DatabaseModule.forRoot({
            ...fixture.databaseOptions,
            entities: [JobEntity],
            healthCheck: false,
          }),
        ],
        providers: [
          JobRepository,
          JobHistoryService,
          SyncProcessor,
          CleanupProcessor,
        ],
      }).compile();
      await moduleRef.init();
      orm = moduleRef.get(CoreMikroORM);
      await orm.schema.create();
      processor = moduleRef.get(SyncProcessor);
      cleanup = moduleRef.get(CleanupProcessor);
    } catch (error) {
      try {
        await moduleRef?.close();
      } finally {
        moduleRef = undefined;
        await fixture.close();
        fixture = undefined;
      }
      throw error;
    }
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await orm.em.fork().nativeDelete(JobEntity, {});
  });
  afterAll(async () => {
    try {
      await moduleRef?.close();
    } finally {
      await fixture?.close();
    }
  });
  /**
   * Applies one snapshot through the persistence processor.
   * @param payload - Source event and snapshot.
   * @returns Persistence completion.
   */
  const apply = (payload: JobContext<typeof SyncJob>["payload"]) =>
    processor.process({ payload } as JobContext<typeof SyncJob>);
  const snapshot = (jobId: string, name: string) => ({
    queue: "reports",
    jobId,
    name,
    status: JobStatus.WAITING,
    createdAt: 1000,
  });
  it("registers ownership after a terminal event without resetting progress", async () => {
    assert(moduleRef);
    const repository = moduleRef.get(JobRepository);
    const key = { queue: "reports", jobId: "finished" };
    await apply({
      eventId: "2000-1",
      snapshot: { ...key, status: JobStatus.COMPLETED, progress: 100 },
    });
    const input = {
      ...key,
      name: "export",
      payload: {},
      headers: { language: "en", timezone: "UTC", auth: { userId: "actor" } },
      createdAt: new Date(1000),
    };
    await TransactionContext.create(orm.em.fork(), async () => {
      const row = await repository.saveSnapshot(input);
      assert.isNotNull(row);
      expect(row).toMatchObject({
        ...input,
        status: JobStatus.COMPLETED,
        progress: 100,
      });
      const duplicate = await repository.saveSnapshot({
        ...input,
        headers: { ...input.headers, language: "fr", timezone: "+08:00" },
      });
      expect(duplicate).toMatchObject({ id: row.id, headers: input.headers });
      await expect(
        repository.saveSnapshot({
          ...input,
          headers: { ...input.headers, auth: { userId: "other" } },
        }),
      ).resolves.toBeNull();
    });
  });

  it("syncs and prunes history independently of a restricted caller that rolls back", async () => {
    assert(fixture);
    await apply({ eventId: "1000-0", snapshot: snapshot("expired", "old") });
    const scoped = orm.em.fork({ session: { role: "authenticated" } });
    const rollback = new Error("roll back caller");
    if (fixture.isPglite) {
      // PGlite uses a single backend connection, so independent autocommit queries
      // cannot interleave while an uncommitted transaction holds the connection lock.
      await TransactionContext.create(scoped, async () => {
        await apply({
          eventId: `${Date.now()}-0`,
          snapshot: snapshot("independent", "saved"),
        });
        await cleanup.process();
      });
      await expect(
        scoped.transactional(async (tx) => {
          const role = () =>
            tx.execute<{ role: string }[]>("select current_user as role");
          expect(await role()).toEqual([{ role: "authenticated" }]);
          throw rollback;
        }),
      ).rejects.toBe(rollback);
    } else {
      await expect(
        scoped.transactional(async (tx) => {
          const role = () =>
            tx.execute<{ role: string }[]>("select current_user as role");
          expect(await role()).toEqual([{ role: "authenticated" }]);
          await apply({
            eventId: `${Date.now()}-0`,
            snapshot: snapshot("independent", "saved"),
          });
          expect(await role()).toEqual([{ role: "authenticated" }]);
          await cleanup.process();
          throw rollback;
        }),
      ).rejects.toBe(rollback);
    }
    expect(await orm.em.fork().count(JobEntity, { jobId: "expired" })).toBe(0);
    expect(await orm.em.fork().count(JobEntity, { jobId: "independent" })).toBe(
      1,
    );
  });
  it("uses application-generated UUIDv7 IDs, retains them on updates and ignores older stream IDs", async () => {
    await apply({ eventId: "1000-10", snapshot: snapshot("ordered", "new") });
    const first = await orm.em
      .fork()
      .findOneOrFail(JobEntity, { jobId: "ordered" });
    expect(first.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    await apply({ eventId: "1000-9", snapshot: snapshot("ordered", "old") });
    await apply({
      eventId: "1000-10",
      snapshot: snapshot("ordered", "duplicate"),
    });
    await apply({
      eventId: "1000-11",
      snapshot: {
        ...snapshot("ordered", "latest"),
        // @ts-expect-error Source snapshots cannot override application-generated UUIDv7 IDs.
        id: "ignore-this",
        lockToken: "obsolete-field",
        opts: { attempts: 5 },
        startedAt: 2000,
        finishedAt: 3000,
      },
    });
    const last = await orm.em
      .fork()
      .findOneOrFail(JobEntity, { jobId: "ordered" });
    expect(last.id).toBe(first.id);
    expect(last.name).toBe("latest");
    expect(last.createdAt).toEqual(new Date(1000));
    expect(last.startedAt).toEqual(new Date(2000));
    expect(last.finishedAt).toEqual(new Date(3000));
    expect(last.lastEventSeq).toBe(11n);
    expect(await orm.em.fork().count(JobEntity, { jobId: "ordered" })).toBe(1);
  });
  it("merges sparse events in one statement without resetting absent fields", async () => {
    const job = snapshot("partial", "export");
    await apply({
      eventId: "1000-0",
      snapshot: {
        ...job,
        payload: { scope: "private" },
        headers: { language: "en", timezone: "UTC" },
        failedReason: "retry",
      },
    });
    const execute = vi.spyOn(orm.em.getConnection(), "execute");
    await apply({
      eventId: "1001-0",
      snapshot: {
        queue: job.queue,
        jobId: job.jobId,
        progress: 0,
        failedReason: null,
      },
    });
    expect(execute).toHaveBeenCalledTimes(1);
    execute.mockRestore();
    const updated = await orm.em
      .fork()
      .findOneOrFail(JobEntity, { jobId: job.jobId });
    expect(updated).toMatchObject({
      name: job.name,
      status: job.status,
      createdAt: new Date(job.createdAt),
      payload: { scope: "private" },
      headers: { language: "en", timezone: "UTC" },
      failedReason: null,
      progress: 0,
    });
  });
  it("compares both bigint components atomically under concurrent consumers", async () => {
    await Promise.all(
      Array.from({ length: 30 }, (_, index) => {
        const seq = (index * 7) % 30;
        return apply({
          eventId: `9007199254740993-${String(seq)}`,
          snapshot: snapshot("race", String(seq)),
        });
      }),
    );
    const row = await orm.em.fork().findOneOrFail(JobEntity, { jobId: "race" });
    expect(row.lastEventMs).toBe(9007199254740993n);
    expect(row.lastEventSeq).toBe(29n);
    expect(row.name).toBe("29");
    expect(await orm.em.fork().count(JobEntity, { jobId: "race" })).toBe(1);
  });
  it("requires an explicit ID for plain SQL inserts", async () => {
    assert(fixture);
    await expect(
      fixture.pool.query(
        `insert into "${fixture.connection.schema}".job (queue, job_id, name, status, created_at) values ('reports', 'sql', 'sql', 'waiting', to_timestamp(0)) returning id`,
      ),
    ).rejects.toMatchObject({ code: "23502" });
  });

  it("orders milliseconds before sequence numbers without losing bigint precision", async () => {
    await apply({
      eventId: "2000-9007199254740993",
      snapshot: snapshot("precision", "initial"),
    });
    await apply({
      eventId: "2000-9007199254740994",
      snapshot: snapshot("precision", "higher-sequence"),
    });
    let row = await orm.em
      .fork()
      .findOneOrFail(JobEntity, { jobId: "precision" });
    expect(row.lastEventSeq).toBe(9007199254740994n);
    expect(row.name).toBe("higher-sequence");
    await apply({
      eventId: "1999-9999999999999999",
      snapshot: snapshot("precision", "older-ms"),
    });
    await apply({
      eventId: "2001-0",
      snapshot: snapshot("precision", "newer-ms"),
    });
    row = await orm.em.fork().findOneOrFail(JobEntity, { jobId: "precision" });
    expect(row.lastEventMs).toBe(2001n);
    expect(row.lastEventSeq).toBe(0n);
    expect(row.name).toBe("newer-ms");
  });

  it("deletes stale records in every state across batches and falls back to creation time", async () => {
    const now = Date.UTC(2026, 9, 23);
    const cutoff = now - 30 * 24 * 60 * 60 * 1000;
    const em = orm.em.fork();
    const statuses = Object.values(JobStatus);
    await em.upsertMany(
      JobEntity,
      Array.from({ length: 1001 }, (_, index) => ({
        queue: "reports",
        jobId: `expired-${String(index)}`,
        name: "report",
        payload: null,
        headers: null,
        status: statuses[index % statuses.length],
        createdAt: new Date(now),
        finishedAt: null,
        lastEventMs: BigInt(cutoff - 1),
      })),
    );
    await em.upsert(JobEntity, {
      queue: "reports",
      jobId: "expired-without-events",
      name: "report",
      payload: null,
      headers: null,
      status: JobStatus.ACTIVE,
      createdAt: new Date(cutoff - 1),
      lastEventMs: 0n,
    });
    const retained = [
      {
        jobId: "event-boundary",
        lastEventMs: BigInt(cutoff),
      },
      ...statuses.map((status) => ({
        jobId: `recent-${status}`,
        status,
        lastEventMs: BigInt(cutoff + 1),
      })),
      {
        jobId: "creation-boundary",
        createdAt: new Date(cutoff),
        lastEventMs: 0n,
      },
      {
        jobId: "recent-without-events",
        createdAt: new Date(cutoff + 1),
        lastEventMs: 0n,
      },
    ];
    await em.upsertMany(
      JobEntity,
      retained.map((row) => ({
        queue: "reports",
        name: "report",
        payload: null,
        headers: null,
        status: JobStatus.COMPLETED,
        createdAt: new Date(0),
        finishedAt: new Date(0),
        ...row,
      })),
    );
    vi.spyOn(Date, "now").mockReturnValue(now);
    await cleanup.process();
    expect(
      (await em.find(JobEntity, {}, { fields: ["jobId"] }))
        .map((row) => row.jobId)
        .sort(),
    ).toEqual(retained.map((row) => row.jobId).sort());
    await cleanup.process();
    expect(await em.count(JobEntity, {})).toBe(retained.length);
  });
});
