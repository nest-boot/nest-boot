import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { Queue } from "./decorators/queue.decorator.js";
import { QueueManager } from "./queue.manager.js";
import { QueueModule } from "./queue.module.js";
import { BaseQueue } from "./queues/base.queue.js";

vi.mock("bullmq", async (original) => {
  const actual = await original<typeof import("bullmq")>();
  const { EventEmitter } = await import("node:events");
  class Transport extends EventEmitter {
    close = vi.fn().mockResolvedValue(undefined);
    run = vi.fn().mockResolvedValue(undefined);
    waitUntilReady = vi.fn().mockResolvedValue(undefined);
    constructor(
      readonly name: string,
      readonly opts: Record<string, unknown>,
    ) {
      super();
    }
  }
  return {
    ...actual,
    Queue: Transport,
    QueueEvents: Transport,
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it("initializes Redis queue infrastructure without database, GraphQL, auth or schedule modules", async () => {
  const app = await Test.createTestingModule({
    imports: [QueueModule],
  }).compile();
  try {
    await app.init();
    expect(app.get(QueueManager).getQueues()).toEqual([]);
    expect(await app.get(QueueManager).start()).toEqual([]);
  } finally {
    await app.close();
  }
});

it("reads environment values when constructing queues and merges QueueModuleOptions", async () => {
  vi.stubEnv("REDIS_URL", "redis://env-host:6385/4");
  vi.stubEnv("QUEUE_PREFIX", "env-prefix");

  @Queue("alpha")
  class AlphaQueue extends BaseQueue {}

  @Queue("beta")
  class BetaQueue extends BaseQueue {
    constructor() {
      super({
        prefix: "beta-override",
        defaultJobOptions: { attempts: 5 },
      });
    }
  }

  @Module({
    imports: [QueueModule],
    providers: [AlphaQueue, BetaQueue],
    exports: [AlphaQueue, BetaQueue],
  })
  class FeatureQueueModule {}

  const fromEnvironment = await Test.createTestingModule({
    imports: [FeatureQueueModule],
  }).compile();

  try {
    await fromEnvironment.init();
    expect(fromEnvironment.get(AlphaQueue).opts).toMatchObject({
      prefix: "env-prefix",
      connection: { host: "env-host", port: 6385, db: 4 },
    });
    expect(fromEnvironment.get(BetaQueue).opts).toMatchObject({
      prefix: "beta-override",
      connection: { host: "env-host", port: 6385, db: 4 },
      defaultJobOptions: { attempts: 5 },
    });
  } finally {
    await fromEnvironment.close();
  }

  const fromRootOverride = await Test.createTestingModule({
    imports: [
      FeatureQueueModule,
      QueueModule.forRootAsync({
        useFactory: async () => {
          await Promise.resolve();
          return {
            connection: { host: "root-redis", port: 6390 },
            prefix: "root-prefix",
            defaultJobOptions: { attempts: 2, removeOnComplete: true },
          };
        },
      }),
    ],
  }).compile();

  try {
    await fromRootOverride.init();
    expect(fromRootOverride.get(AlphaQueue).opts).toMatchObject({
      prefix: "root-prefix",
      connection: { host: "root-redis", port: 6390 },
      defaultJobOptions: { attempts: 2, removeOnComplete: true },
    });
    expect(fromRootOverride.get(BetaQueue).opts).toMatchObject({
      prefix: "beta-override",
      connection: { host: "root-redis", port: 6390 },
      defaultJobOptions: { attempts: 5, removeOnComplete: true },
    });
  } finally {
    await fromRootOverride.close();
  }
});
