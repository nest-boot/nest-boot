import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ConfigModule } from "@nest-boot/config";
import { Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { Queue } from "../../src/decorators/queue.decorator.js";
import { QueueManager } from "../../src/queue.manager.js";
import { QueueModule } from "../../src/queue.module.js";
import { BaseQueue } from "../../src/queues/base.queue.js";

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

it("awaits asynchronous ConfigModule loading before constructing queues and merges QueueModuleOptions", async () => {
  const envDir = await mkdtemp(join(tmpdir(), "nest-boot-queue-env-"));
  const envFile = join(envDir, ".custom.env");
  await writeFile(
    envFile,
    "REDIS_URL=redis://env-host:6385/4\nQUEUE_PREFIX=env-prefix\n",
  );
  delete process.env.REDIS_URL;
  delete process.env.QUEUE_PREFIX;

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

  const fromAsyncConfig = await Test.createTestingModule({
    imports: [
      FeatureQueueModule,
      ConfigModule.forRootAsync({
        useFactory: async () => {
          await new Promise((resolve) => setTimeout(resolve, 25));
          return { envFilePath: envFile };
        },
      }),
    ],
  }).compile();

  try {
    await fromAsyncConfig.init();
    expect(fromAsyncConfig.get(AlphaQueue).opts).toMatchObject({
      prefix: "env-prefix",
      connection: { host: "env-host", port: 6385, db: 4 },
    });
    expect(fromAsyncConfig.get(BetaQueue).opts).toMatchObject({
      prefix: "beta-override",
      connection: { host: "env-host", port: 6385, db: 4 },
      defaultJobOptions: { attempts: 5 },
    });
  } finally {
    await fromAsyncConfig.close();
    await rm(envDir, { recursive: true, force: true });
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
