import { RequestContext } from "@nest-boot/request-context";
import { UnauthorizedException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { Queue as NativeQueue } from "bullmq";
import { z } from "zod";

import {
  BaseJob,
  BaseQueue,
  Job,
  JOB_REF,
  JobContext,
  type JobHeaders,
  Processor,
  Queue,
  QueueManager,
  QueueModule,
} from "../../src/index.js";
import { createRedisFixture } from "../redis.fixture.js";

describe("transport context", () => {
  let fixture: Awaited<ReturnType<typeof createRedisFixture>>;
  let app: TestingModule;
  let raw: NativeQueue;
  const actor = Symbol("actor");
  const seen = vi.fn();
  const loadIdentity = vi.fn(() => Promise.resolve());

  @Queue("context")
  class TestQueue extends BaseQueue {
    constructor() {
      super({ ...fixture.options, concurrency: 3 });
    }
  }
  @Job(TestQueue)
  class ProtectedJob extends BaseJob {
    readonly payloadSchema = z.strictObject({ id: z.string() });
    override readonly authorization = {
      select(headers: JobHeaders) {
        return headers.subject ? headers : undefined;
      },
      async restore(auth: JobHeaders) {
        await loadIdentity();
        if (!auth.subject || auth.credential !== "key") {
          throw new UnauthorizedException();
        }
        RequestContext.set(actor, auth.subject);
      },
      capture() {
        return {
          subject: RequestContext.getOrThrow<string>(actor),
          credential: "key",
        };
      },
    };
  }
  @Job(TestQueue)
  class PlainJob extends BaseJob {
    readonly payloadSchema = z.strictObject({ id: z.string() });
  }
  class TestProcessor<J extends typeof PlainJob> {
    async process(job: JobContext<J>) {
      await Promise.resolve();
      expect(RequestContext.get(JOB_REF)).toBe(job);
      expect(RequestContext.get(JobContext)).toBe(job);
      expect(job.headers.language).toBe(RequestContext.getLanguage());
      expect(job.headers.timezone).toBe(RequestContext.getTimezone());
      expect(job.headers.subject).toBe(RequestContext.get(actor));
      seen(
        job.payload,
        RequestContext.get(actor),
        RequestContext.getLanguage(),
        RequestContext.getTimezone(),
      );
    }
  }
  @Processor(ProtectedJob)
  class ProtectedProcessor extends TestProcessor<typeof ProtectedJob> {}
  @Processor(PlainJob)
  class PlainProcessor extends TestProcessor<typeof PlainJob> {}

  beforeAll(async () => {
    fixture = await createRedisFixture();
    raw = new NativeQueue("context", fixture.options);
    app = await Test.createTestingModule({
      imports: [QueueModule.forRoot()],
      providers: [
        TestQueue,
        ProtectedJob,
        ProtectedProcessor,
        PlainJob,
        PlainProcessor,
      ],
    }).compile();
    await app.init();
    await app.get(QueueManager).start();
  });
  afterAll(async () => {
    await app?.close();
    await raw?.close();
    await fixture?.close();
  });

  it("isolates parallel submissions and restores their own headers", async () => {
    const submit = (user: string, zone: string) =>
      RequestContext.run(
        async () => {
          RequestContext.set(actor, user);
          RequestContext.setLanguage(user);
          RequestContext.setTimezone(zone);
          const data = Object.freeze({ id: user });
          const pending = app
            .get(ProtectedJob)
            .addBulk([{ payload: data }, { payload: { id: user + "2" } }]);
          const plain = app.get(PlainJob).add({ id: user + "-plain" });
          RequestContext.set(actor, "later");
          RequestContext.setLanguage("de");
          RequestContext.setTimezone("UTC");
          const [jobs] = await Promise.all([pending, plain]);
          for (const job of jobs) {
            const stored = await raw.getJob(String(job.id));
            expect(stored?.data).toEqual(job.data);
            expect(stored?.data).toMatchObject({
              headers: {
                subject: user,
                credential: "key",
                timezone: zone,
              },
            });
            await expect(job.updateData(job.data)).rejects.toThrow(
              "authorized job",
            );
          }
        },
        { type: "http" },
      );
    await Promise.all([submit("en", "+08:00"), submit("fr", "-03:30")]);
    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledTimes(6);
    });
    for (const [user, zone] of [
      ["en", "+08:00"],
      ["fr", "-03:30"],
    ]) {
      for (const id of [user, user + "2"]) {
        expect(seen).toHaveBeenCalledWith({ id }, user, user, zone);
      }
      expect(seen).toHaveBeenCalledWith(
        { id: user + "-plain" },
        undefined,
        user,
        zone,
      );
    }
    for (const job of await app.get(TestQueue).getJobs(["completed"])) {
      expect(job.data.payload).not.toHaveProperty("headers");
    }
  });

  it("preserves the submitter and payload protection on delayed job reads", async () => {
    const producer = app.get(ProtectedJob);
    const job = await RequestContext.run(
      () => {
        RequestContext.set(actor, "owner");
        return producer.add({ id: "later" }, { delay: 60000 });
      },
      { type: "http" },
    );
    const stored = (await producer.queue.getDelayed()).find(
      (item) => item.id === job.id,
    );
    assert.isDefined(stored);
    expect(app.get(QueueManager).getJobData(stored)).toMatchObject({
      payload: { id: "later" },
      headers: { subject: "owner", credential: "key" },
    });
    await expect(stored.updateData(stored.data)).rejects.toThrow(
      "authorized job",
    );
    await stored.remove();
  });

  it("refuses partial batches, duplicate IDs and recurring authorization", async () => {
    const producer = app.get(ProtectedJob);
    const count = await raw.count();
    await RequestContext.run(
      async () => {
        RequestContext.set(actor, "alice");
        await expect(
          producer.addBulk([
            { payload: { id: "ok" } },
            { payload: { id: 123 } as never },
          ]),
        ).rejects.toThrow();
        const item = { payload: { id: "x" }, opts: { jobId: "duplicate" } };
        await expect(producer.addBulk([item, item])).rejects.toThrow(
          "Duplicate",
        );
        await expect(
          producer.upsertJobScheduler(
            "hourly",
            { every: 3600000 },
            item.payload,
          ),
        ).rejects.toThrow("schedule");
      },
      { type: "http" },
    );
    expect(await raw.count()).toBe(count);
  });

  it("retries transient failures while loading the submitter", async () => {
    loadIdentity.mockRejectedValueOnce(new Error("Database unavailable"));
    const job = await raw.add(
      "protected",
      {
        payload: { id: "retry" },
        headers: {
          language: "fr",
          timezone: "UTC",
          subject: "bob",
          credential: "key",
        },
      },
      { attempts: 2 },
    );
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("completed");
    });
    expect((await raw.getJob(String(job.id)))?.attemptsMade).toBe(2);
    expect(seen).toHaveBeenCalledWith({ id: "retry" }, "bob", "fr", "UTC");
  });

  it("rejects missing credentials, invalid credential IDs and unexpected credentials on plain jobs", async () => {
    const envelope = {
      language: "zh",
      timezone: "UTC",
      subject: "alice",
      credential: "other",
    };
    const data = { payload: { id: "unauthorized" }, headers: envelope };
    for (const job of [
      await raw.add("protected", { id: "unauthorized" }, { attempts: 3 }),
      await raw.add("protected", data, { attempts: 3 }),
      await raw.add(
        "protected",
        {
          ...data,
          headers: {
            ...envelope,
            credential: 123,
          },
        },
        { attempts: 3 },
      ),
      await raw.add("plain", data, { attempts: 3 }),
    ]) {
      await vi.waitFor(async () => {
        expect(await job.getState()).toBe("failed");
      });
      expect((await raw.getJob(String(job.id)))?.attemptsMade).toBe(1);
    }
    expect(seen.mock.calls.some(([data]) => data.id === "unauthorized")).toBe(
      false,
    );
  });
});
