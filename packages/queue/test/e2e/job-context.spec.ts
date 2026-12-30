import { RequestContext } from "@nest-boot/request-context";
import { UnauthorizedException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { Queue as NativeQueue } from "bullmq";
import { z } from "zod";

import {
  BaseAuthJob,
  BaseJob,
  BaseQueue,
  Job,
  JOB_REF,
  type JobAuth,
  type JobExecution,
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

  @Queue("context")
  class TestQueue extends BaseQueue {
    constructor() {
      super({ ...fixture.options, concurrency: 3 });
    }
  }
  @Job(TestQueue)
  class ProtectedJob extends BaseAuthJob<string> {
    readonly dataSchema = z.strictObject({ id: z.string() });
    permissions(data: Record<string, unknown>) {
      return [String(data.id)];
    }
    protected readonly jobAuthService = {
      capture([id]: readonly string[]) {
        if (id === "denied") {
          throw new Error("denied");
        }
        return {
          userId: RequestContext.getOrThrow<string>(actor),
          permissions: [["item", id]] as [string, string][],
        };
      },
      restore(auth: JobAuth, [id]: readonly string[], ctx: RequestContext) {
        if (!auth.userId || auth.permissions[0]?.[1] !== id) {
          throw new UnauthorizedException();
        }
        ctx.set(actor, auth.userId);
      },
    };
  }
  @Job(TestQueue)
  class PlainJob extends BaseJob {
    readonly dataSchema = z.strictObject({ id: z.string() });
  }
  @Processor(ProtectedJob)
  class ProtectedProcessor {
    async process(job: JobExecution<typeof ProtectedJob>) {
      await Promise.resolve();
      expect(RequestContext.get(JOB_REF)).toBe(job);
      seen(
        job.data,
        RequestContext.get(actor),
        RequestContext.getLanguage(),
        RequestContext.getTimezone(),
      );
    }
  }
  @Processor(PlainJob)
  class PlainProcessor extends ProtectedProcessor {}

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

  it("isolates parallel submissions and strips internal data from every public view", async () => {
    const submit = (user: string, zone: string) =>
      RequestContext.run(
        async () => {
          RequestContext.set(actor, user);
          RequestContext.setLanguage(user);
          RequestContext.setTimezone(zone);
          const data = Object.freeze({ id: user });
          const jobs = await app
            .get(ProtectedJob)
            .addBulk([{ data }, { data: { id: user + "2" } }]);
          for (const job of jobs) {
            expect(job.data).not.toHaveProperty("__REQUEST_CONTEXT__");
            const stored = await raw.getJob(String(job.id));
            expect(stored?.data).toMatchObject({
              __REQUEST_CONTEXT__: {
                auth: { userId: user, permissions: [["item", job.data.id]] },
                timezone: zone,
              },
            });
            await expect(job.updateData(data)).rejects.toThrow(
              "authorized job",
            );
          }
          await app.get(PlainJob).add({ id: user + "-plain" });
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
      expect(job.data).not.toHaveProperty("__REQUEST_CONTEXT__");
    }
  });

  it("refuses injection, partial batches, duplicate IDs and recurring authorization", async () => {
    const producer = app.get(ProtectedJob);
    const count = await raw.count();
    await RequestContext.run(
      async () => {
        RequestContext.set(actor, "alice");
        await expect(
          producer.add({ id: "x", __REQUEST_CONTEXT__: undefined } as never),
        ).rejects.toThrow("Reserved");
        await expect(
          producer.addBulk([
            { data: { id: "ok" } },
            { data: { id: "denied" } },
          ]),
        ).rejects.toThrow("denied");
        const item = { data: { id: "x" }, opts: { jobId: "duplicate" } };
        await expect(producer.addBulk([item, item])).rejects.toThrow(
          "Duplicate",
        );
        await expect(
          producer.upsertJobScheduler("hourly", { every: 3600000 }, item.data),
        ).rejects.toThrow("schedule");
      },
      { type: "http" },
    );
    expect(await raw.count()).toBe(count);
  });

  it("rejects missing credentials, incorrect permissions and unexpected credentials on plain jobs", async () => {
    const envelope = {
      language: "zh",
      timezone: "UTC",
      auth: { userId: "alice", permissions: [["item", "other"]] },
    };
    const data = { id: "unauthorized", __REQUEST_CONTEXT__: envelope };
    for (const job of [
      await raw.add("protected", { id: "unauthorized" }, { attempts: 3 }),
      await raw.add("protected", data, { attempts: 3 }),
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
