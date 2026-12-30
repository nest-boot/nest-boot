import { Inject } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { Job as BullmqJob, Queue as BullmqQueue } from "bullmq";
import { z } from "zod";

import {
  BaseJob,
  BaseQueue,
  Job,
  JobContext,
  Processor,
  Queue,
  QueueManager,
  QueueModule,
} from "../../src/index.js";
import { createRedisFixture } from "../redis.fixture.js";

describe("Redis job schema contracts", () => {
  let fixture: Awaited<ReturnType<typeof createRedisFixture>>;
  let app: TestingModule;
  let raw: BullmqQueue;
  const handled = vi.fn();
  const backoffStrategy = vi.fn(() => 0);

  @Queue("typed")
  class TypedQueue extends BaseQueue {
    constructor() {
      super({
        ...fixture.options,
        concurrency: 2,
        skipVersionCheck: false,
        settings: { repeatKeyHashAlgorithm: "sha256" },
        defaultJobOptions: { attempts: 2, priority: 1 },
      });
    }
  }

  const emailAttempts = { provide: Symbol("email attempts"), useValue: 3 };
  @Job(TypedQueue)
  class SendEmailJob extends BaseJob {
    constructor(@Inject(emailAttempts.provide) attempts: number) {
      super({ attempts });
    }
    readonly payloadSchema = z.object({
      text: z.string().transform((text) => text.length),
    });
    readonly resultSchema = z.object({ length: z.number() });
  }

  class ConfiguredSendEmailJob extends SendEmailJob {}

  @Job(TypedQueue, "result-length")
  class ResultLengthJob extends BaseJob {
    readonly payloadSchema = z.object({});
    readonly resultSchema = z.string().transform((value) => value.length);
  }

  @Job(TypedQueue, "update-and-retry")
  class UpdateAndRetryJob extends BaseJob {
    readonly payloadSchema = z.object({
      text: z.string().transform(async (text) => {
        await Promise.resolve();
        return text.length;
      }),
    });
    readonly resultSchema = z.number();
  }

  @Job(TypedQueue, "original-values")
  class OriginalValuesJob extends BaseJob {
    readonly payloadSchema = z.object({
      count: z.coerce.number(),
      label: z.string().default("default"),
    });
    readonly resultSchema = z.object({
      count: z.coerce.number(),
      label: z.string().default("default"),
    });
  }

  @Job(TypedQueue, "bad-result")
  class BadResultJob extends BaseJob {
    readonly payloadSchema = z.object({});
    readonly resultSchema = z.number();
  }

  @Job(TypedQueue, "bad-void")
  class BadVoidJob extends BaseJob {
    readonly payloadSchema = z.object({});
  }

  @Processor(SendEmailJob)
  class SendEmailProcessor {
    async process(job: JobContext<typeof SendEmailJob>) {
      handled(job.name, job.payload);
      await Promise.resolve();
      return { length: job.payload.text };
    }
  }
  @Processor(ResultLengthJob)
  class ResultLengthProcessor {
    async process() {
      await Promise.resolve();
      return "checked";
    }
  }
  @Processor(UpdateAndRetryJob)
  class UpdateAndRetryProcessor {
    async process(job: JobContext<typeof UpdateAndRetryJob>) {
      handled(job.name, job.payload);
      if (job.attemptsMade === 0) {
        expect(job).toBeInstanceOf(JobContext);
        expect(job).not.toHaveProperty("updateData");
        expect(job.maxAttempts).toBe(2);
        throw new Error("Retry from the original input");
      }
      return job.payload.text;
    }
  }
  @Processor(OriginalValuesJob)
  class OriginalValuesProcessor {
    async process(job: JobContext<typeof OriginalValuesJob>) {
      expectTypeOf(job.payload.label).toEqualTypeOf<string>();
      expectTypeOf(job.payload.count).toEqualTypeOf<number>();
      handled(job.name, job.payload);
      await Promise.resolve();
      return job.payload;
    }
  }
  @Processor(BadResultJob)
  class BadResultProcessor {
    async process() {
      await Promise.resolve();
      // Simulate JavaScript or a cast bypassing the static result contract.
      return "invalid-result" as never;
    }
  }
  @Processor(BadVoidJob)
  class BadVoidProcessor {
    async process() {
      await Promise.resolve();
      return "undeclared-result" as never;
    }
  }

  beforeAll(async () => {
    fixture = await createRedisFixture();
    app = await Test.createTestingModule({
      imports: [
        QueueModule.forRoot({
          concurrency: 4,
          lockDuration: 45000,
          skipVersionCheck: true,
          settings: { backoffStrategy },
        }),
      ],
      providers: [
        TypedQueue,
        emailAttempts,
        { provide: SendEmailJob, useClass: ConfiguredSendEmailJob },
        SendEmailProcessor,
        ResultLengthJob,
        ResultLengthProcessor,
        UpdateAndRetryJob,
        UpdateAndRetryProcessor,
        OriginalValuesJob,
        OriginalValuesProcessor,
        BadResultJob,
        BadResultProcessor,
        BadVoidJob,
        BadVoidProcessor,
      ],
    }).compile();
    await app.init();
    raw = new BullmqQueue("typed", fixture.options);
    await app.get(QueueManager).start();
  });

  afterAll(async () => {
    await app?.close();
    await raw?.close();
    await fixture?.close();
  });
  beforeEach(() => {
    handled.mockClear();
  });

  it("exposes submission methods only on the job provider", () => {
    const producer = app.get(SendEmailJob);
    expect(producer.queue).toBe(app.get(TypedQueue));
    for (const method of ["add", "addBulk", "upsertJobScheduler"] as const) {
      expect(producer[method]).toBeTypeOf("function");
      expect(producer.queue).not.toHaveProperty(method);
    }
  });

  it("applies root defaults and queue overrides to the live Worker and producer", () => {
    const queue = app.get(TypedQueue);
    const shared = {
      prefix: fixture.prefix,
      skipVersionCheck: false,
      settings: { repeatKeyHashAlgorithm: "sha256", backoffStrategy },
    };
    expect(queue.opts).toMatchObject(shared);
    expect(queue.queueEvents.opts.skipVersionCheck).toBe(false);
    expect(queue.worker.opts).toMatchObject({
      ...shared,
      lockDuration: 45000,
      autorun: false,
    });
    expect(queue.worker.concurrency).toBe(2);
  });

  it("passes the parsed payload to the processor and keeps original input in Redis", async () => {
    const queue = app.get(TypedQueue);
    const job = await app.get(SendEmailJob).add({ text: "hello" });
    expectTypeOf(job.data.payload.text).toEqualTypeOf<string>();
    expectTypeOf(job.returnvalue).toEqualTypeOf<{ length: number }>();
    expect(job).toBeInstanceOf(BullmqJob);
    expect(job.data.payload.text).toBe("hello");
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("completed");
    });
    const stored = await queue.getJob(String(job.id));
    expect(stored?.data.payload).toEqual({ text: "hello" });
    expect(stored?.returnvalue).toEqual({ length: 5 });
    expect(handled).toHaveBeenCalledWith("send-email", { text: 5 });
  });

  it("validates results and stores their original values", async () => {
    const queue = app.get(TypedQueue);
    const job = await app.get(ResultLengthJob).add({});
    expectTypeOf(job.returnvalue).toEqualTypeOf<string>();
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("completed");
    });
    expect((await queue.getJob(String(job.id)))?.returnvalue).toBe("checked");
  });

  it("applies asynchronous transforms to the original input on every attempt", async () => {
    const queue = app.get(TypedQueue);
    const job = await app
      .get(UpdateAndRetryJob)
      .add({ text: "hello" }, { attempts: 2, backoff: { type: "instant" } });
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("completed");
    });
    const stored = await queue.getJob(String(job.id));
    expect(stored?.data.payload).toEqual({ text: "hello" });
    expect(stored?.returnvalue).toBe(5);
    expect(stored?.attemptsMade).toBe(2);
    expect(backoffStrategy).toHaveBeenCalledOnce();
    expect(handled.mock.calls).toEqual([
      ["update-and-retry", { text: 5 }],
      ["update-and-retry", { text: 5 }],
    ]);
  });

  it("validates and enqueues the same JSON even when the caller reuses a nested object", async () => {
    const data = { count: "12", extra: { label: "before" } };
    const job = app.get(OriginalValuesJob);
    const single = job.add(data);
    const bulk = job.addBulk([{ payload: data }]);
    data.count = "invalid";
    data.extra.label = "after";
    const expected = { count: "12", extra: { label: "before" } };
    const [one, [two]] = await Promise.all([single, bulk]);
    for (const submitted of [one, two]) {
      await vi.waitFor(async () => {
        expect(await submitted.getState()).toBe("completed");
      });
      const stored = await app.get(TypedQueue).getJob(String(submitted.id));
      expect(stored?.data.payload).toEqual(expected);
    }
  });

  it("applies defaults, coercions and field stripping only to the processor input", async () => {
    const data = { count: "12", extra: "keep" };
    const queue = app.get(TypedQueue);
    const job = await app.get(OriginalValuesJob).add(data);
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("completed");
    });
    const stored = await queue.getJob(String(job.id));
    expect(stored?.data.payload).toEqual(data);
    const parsed = { count: 12, label: "default" };
    expect(stored?.returnvalue).toEqual(parsed);
    expect(handled).toHaveBeenCalledExactlyOnceWith("original-values", parsed);
  });

  it("validates data changed by native updateData before a retry enters the handler", async () => {
    const processor = app.get(UpdateAndRetryProcessor);
    const process = vi
      .spyOn(processor, "process")
      .mockImplementationOnce(async (job) => {
        const stored = await raw.getJob(job.id);
        assert.isDefined(stored);
        await stored.updateData({ ...stored.data, payload: { text: 123 } });
        throw new Error("Retry with invalid input");
      });
    try {
      const job = await app
        .get(UpdateAndRetryJob)
        .add({ text: "hello" }, { attempts: 2 });
      await vi.waitFor(async () => {
        expect(await job.getState()).toBe("failed");
      });
      const stored = await raw.getJob(String(job.id));
      expect(stored?.attemptsMade).toBe(2);
      expect(stored?.failedReason).toContain("invalid_type");
      expect(stored?.failedReason).toContain('"text"');
      expect(process).toHaveBeenCalledOnce();
    } finally {
      process.mockRestore();
    }
  });
  it("rejects invalid payloads before creating Redis jobs, including whole batches", async () => {
    const count = await raw.count();
    await expect(
      app.get(SendEmailJob).add({ text: 123 } as never),
    ).rejects.toThrow();
    await expect(
      app
        .get(SendEmailJob)
        .addBulk([
          { payload: { text: "valid" } },
          { payload: { text: 123 } as never },
        ]),
    ).rejects.toThrow();
    expect(await raw.count()).toBe(count);
    expect(handled).not.toHaveBeenCalled();
  });

  it.each([
    ["send-email", { text: 123 }],
    ["unknown", {}],
  ])(
    "rejects an externally written invalid %s job before invoking the Processor",
    async (name, data) => {
      const job = await raw.add(name, {
        payload: data,
        headers: { language: "en", timezone: "UTC" },
      });
      await vi.waitFor(async () => {
        expect(await job.getState()).toBe("failed");
      });
      expect(handled).not.toHaveBeenCalled();
    },
  );

  it.each(["bad-result", "bad-void"] as const)(
    "fails %s instead of completing an invalid return value",
    async (name) => {
      const job = await raw.add(name, {
        payload: {},
        headers: { language: "en", timezone: "UTC" },
      });
      await vi.waitFor(async () => {
        expect(await job.getState()).toBe("failed");
      });
      expect((await raw.getJob(String(job.id)))?.failedReason).toBeTruthy();
    },
  );

  it("assigns distinct UUIDv7 IDs to single and bulk submissions and preserves supplied IDs", async () => {
    const producer = app.get(ResultLengthJob);
    const data = {};
    const single = await producer.add(data);
    const custom = await producer.add(data, { jobId: "single-email" });
    const [first, second, third] = await producer.addBulk([
      { payload: data },
      { payload: data, opts: { jobId: "batch-email" } },
      { payload: data },
    ]);
    const ids = [single.id, first.id, third.id];
    expect(z.array(z.uuidv7()).parse(ids)).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    expect(custom.id).toBe("single-email");
    expect(second.id).toBe("batch-email");
  });

  it("merges queue, job and call defaults for single, bulk and scheduled jobs", async () => {
    const producer = app.get(SendEmailJob);
    const data = { text: "options" };
    const single = await producer.add(data);
    const [first, second] = await producer.addBulk([
      { payload: data },
      { payload: data, opts: { attempts: 4 } },
    ]);
    const scheduled = await producer.upsertJobScheduler(
      "weekly-email",
      { every: 604800000 },
      data,
      { attempts: 5 },
    );
    try {
      assert.isDefined(scheduled);
      expect(await producer.queue.getJobSchedulerIds()).toContain(
        "weekly-email",
      );
      expect(
        [single, first, second, scheduled].map((job) => [
          job.name,
          job.opts.priority,
          job.opts.attempts,
        ]),
      ).toEqual([
        ["send-email", 1, 3],
        ["send-email", 1, 3],
        ["send-email", 1, 4],
        ["send-email", 1, 5],
      ]);
    } finally {
      await producer.queue.removeJobScheduler("weekly-email");
    }
  });
  it("returns undefined when the schedule has exhausted its limit", async () => {
    const job = await app
      .get(SendEmailJob)
      .upsertJobScheduler(
        "finished",
        { every: 1000, limit: 1, count: 1 },
        { text: "done" },
      );
    expect(job).toBeUndefined();
  });

  it("shares one Worker across the queue's handlers", async () => {
    expect(await raw.getWorkers()).toHaveLength(1);
  });

  it("rejects a partially configured consumer before starting a Worker", async () => {
    const partial = await Test.createTestingModule({
      imports: [QueueModule],
      providers: [
        emailAttempts,
        TypedQueue,
        SendEmailJob,
        ResultLengthJob,
        ResultLengthProcessor,
      ],
    }).compile();
    try {
      await partial.init();
      await expect(partial.get(QueueManager).start()).rejects.toThrow(
        'Missing processor for job "send-email"',
      );
      expect(() => partial.get(TypedQueue).worker).toThrow(
        "Worker is not initialized",
      );
    } finally {
      await partial.close();
    }
  });

  it("rejects duplicate wire names even when the job classes differ", async () => {
    @Job(TypedQueue, "send-email")
    class DuplicateJob extends SendEmailJob {}
    const duplicate = await Test.createTestingModule({
      imports: [QueueModule],
      providers: [emailAttempts, TypedQueue, SendEmailJob, DuplicateJob],
    }).compile();
    try {
      await expect(duplicate.init()).rejects.toThrow(
        'Duplicate job "send-email"',
      );
    } finally {
      await duplicate.close();
    }
  });
  it("rejects a previously queued unknown name without retrying", async () => {
    const job = await raw.add("removed-job", {}, { attempts: 5 });
    await vi.waitFor(async () => {
      expect(await job.getState()).toBe("failed");
    });
    expect((await raw.getJob(String(job.id)))?.attemptsMade).toBe(1);
    expect(() => app.get(QueueManager).getJobData(job)).toThrow(
      "registered queue and job definition",
    );
  });
});
