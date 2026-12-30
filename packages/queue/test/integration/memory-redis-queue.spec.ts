import { createMemoryRedisConnection, RedisModule } from "@nest-boot/redis";
import { Test } from "@nestjs/testing";
import { Redis } from "ioredis";
import { z } from "zod";

import {
  BaseJob,
  BaseQueue,
  Job,
  type JobContext,
  Processor,
  Queue,
  QueueManager,
  QueueModule,
} from "../../src/index.js";

describe("In-memory socketless Redis & BullMQ integration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shares an unnamed memory:// store across RedisModule and QueueModule within one container while isolating sibling containers", async () => {
    vi.stubEnv("REDIS_URL", "memory://");

    @Queue("notifications")
    class NotificationQueue extends BaseQueue {}

    @Job(NotificationQueue)
    class NotifyJob extends BaseJob {
      readonly payloadSchema = z.object({ key: z.string(), value: z.string() });
      readonly resultSchema = z.string();
    }

    @Processor(NotifyJob)
    class NotifyProcessor {
      constructor(private readonly redis: Redis) {}

      async process(job: JobContext<typeof NotifyJob>): Promise<string> {
        await this.redis.set(job.payload.key, job.payload.value);
        return `stored:${job.payload.value}`;
      }
    }

    const [containerOne, containerTwo] = await Promise.all([
      Test.createTestingModule({
        imports: [RedisModule.forRoot(), QueueModule.forRoot()],
        providers: [NotificationQueue, NotifyJob, NotifyProcessor],
      }).compile(),
      Test.createTestingModule({
        imports: [RedisModule.forRoot(), QueueModule.forRoot()],
        providers: [NotificationQueue, NotifyJob, NotifyProcessor],
      }).compile(),
    ]);

    try {
      await Promise.all([containerOne.init(), containerTwo.init()]);
      await containerOne.get(QueueManager).start();

      const redisOne = containerOne.get(Redis);
      const redisTwo = containerTwo.get(Redis);
      const queueOne = containerOne.get(NotificationQueue);
      const notifyOne = containerOne.get(NotifyJob);

      const submitted = await notifyOne.add({
        key: "tenant:marker",
        value: "container-one-only",
      });
      const result = await submitted.waitUntilFinished(
        queueOne.queueEvents,
        5000,
      );

      expect(result).toBe("stored:container-one-only");
      // RedisModule and QueueModule in containerOne share the same memory:// keyspace:
      expect(await redisOne.get("tenant:marker")).toBe("container-one-only");
      const bullKeysOne = await redisOne.keys("bull:notifications:*");
      expect(bullKeysOne.length).toBeGreaterThan(0);

      // containerTwo has its own isolated unnamed memory:// keyspace:
      expect(await redisTwo.get("tenant:marker")).toBeNull();
      expect(
        await containerTwo.get(NotificationQueue).getJobs(["completed"]),
      ).toEqual([]);
      expect(
        await containerOne.get(NotificationQueue).getJobs(["completed"]),
      ).toHaveLength(1);
    } finally {
      await Promise.all([containerOne.close(), containerTwo.close()]);
    }
  });

  it("shares named memory://<name> URLs across separate producer and worker containers and supports programmatic connections", async () => {
    @Queue("shared-work")
    class SharedWorkQueue extends BaseQueue {}

    @Job(SharedWorkQueue)
    class ComputeJob extends BaseJob {
      readonly payloadSchema = z.object({ n: z.number() });
      readonly resultSchema = z.number();
    }

    @Processor(ComputeJob)
    class ComputeProcessor {
      async process(job: JobContext<typeof ComputeJob>): Promise<number> {
        await Promise.resolve();
        return job.payload.n * 3;
      }
    }

    const sharedUrl = "memory://cross-container-test";
    const producerApp = await Test.createTestingModule({
      imports: [QueueModule.forRoot({ url: sharedUrl })],
      providers: [SharedWorkQueue, ComputeJob],
    }).compile();

    const workerApp = await Test.createTestingModule({
      imports: [
        RedisModule.forRoot({ url: sharedUrl }),
        QueueModule.forRoot({ url: sharedUrl }),
      ],
      providers: [SharedWorkQueue, ComputeJob, ComputeProcessor],
    }).compile();

    try {
      await Promise.all([producerApp.init(), workerApp.init()]);
      await workerApp.get(QueueManager).start();

      const job = await producerApp.get(ComputeJob).add({ n: 14 });
      const finished = await job.waitUntilFinished(
        producerApp.get(SharedWorkQueue).queueEvents,
        5000,
      );
      expect(finished).toBe(42);
    } finally {
      await producerApp.close();
      await workerApp.close();
    }

    // Also verify explicit createMemoryRedisConnection() programmatic connection:
    const explicit = await createMemoryRedisConnection();
    const explicitApp = await Test.createTestingModule({
      imports: [QueueModule.forRoot({ connection: explicit })],
      providers: [SharedWorkQueue, ComputeJob, ComputeProcessor],
    }).compile();
    try {
      await explicitApp.init();
      await explicitApp.get(QueueManager).start();
      const job = await explicitApp.get(ComputeJob).add({ n: 5 });
      expect(
        await job.waitUntilFinished(
          explicitApp.get(SharedWorkQueue).queueEvents,
          5000,
        ),
      ).toBe(15);
    } finally {
      await explicitApp.close();
      await explicit.close();
    }
  });
});
