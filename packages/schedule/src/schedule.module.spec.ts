import { Test } from "@nestjs/testing";

const { createQueue } = vi.hoisted(() => ({ createQueue: vi.fn() }));

vi.mock("@nest-boot/queue", async () => {
  const { Module } = await import("@nestjs/common");

  @Module({})
  class QueueModule {}

  return {
    Queue: vi.fn(() => vi.fn()),
    BaseQueue: class BaseQueue {
      constructor(...args: unknown[]) {
        createQueue(...args);
      }
    },
    Processor: vi.fn(() => vi.fn()),
    BaseProcessor: class BaseProcessor {
      constructor(readonly workerOptions: Record<string, unknown> = {}) {}
    },
    QueueModule,
  };
});

import { ScheduleProcessor } from "./processors/schedule.processor.js";
import { MODULE_OPTIONS_TOKEN } from "./schedule.constants.js";
import { ScheduleModule } from "./schedule.module.js";
import { ScheduleQueue } from "./schedule.queue.js";

describe("ScheduleModule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["default", "sync", "async"] as const)(
    "injects %s configuration into ScheduleQueue and ScheduleProcessor without mutating options",
    async (mode) => {
      const options = {
        connection: { host: "schedule.redis" },
        prefix: "billing-schedule",
        concurrency: 3,
      };
      const module = await Test.createTestingModule({
        imports: [
          mode === "default"
            ? ScheduleModule
            : mode === "sync"
              ? ScheduleModule.forRoot(options)
              : ScheduleModule.forRootAsync({
                  useFactory: async () => await Promise.resolve(options),
                }),
        ],
      }).compile();
      try {
        expect(module.get(ScheduleQueue)).toBeInstanceOf(ScheduleQueue);
        expect(module.get(ScheduleProcessor).workerOptions.concurrency).toBe(
          mode === "default" ? 1 : 3,
        );
        expect(module.get(MODULE_OPTIONS_TOKEN)).toEqual(
          mode === "default" ? { concurrency: 1 } : options,
        );
        expect(createQueue).toHaveBeenCalledExactlyOnceWith(
          mode === "default"
            ? {}
            : {
                connection: options.connection,
                prefix: "billing-schedule",
              },
        );
        expect(options).toEqual({
          connection: { host: "schedule.redis" },
          prefix: "billing-schedule",
          concurrency: 3,
        });
      } finally {
        await module.close();
      }
    },
  );

  it("reads SCHEDULE_QUEUE_PREFIX and QUEUE_PREFIX presets while letting explicit options override", async () => {
    vi.stubEnv("QUEUE_PREFIX", "global-prefix");
    const fromQueueEnv = await Test.createTestingModule({
      imports: [ScheduleModule],
    }).compile();
    try {
      expect(createQueue).toHaveBeenLastCalledWith({
        prefix: "global-prefix",
      });
    } finally {
      await fromQueueEnv.close();
    }

    vi.stubEnv("SCHEDULE_QUEUE_PREFIX", "schedule-prefix");
    const fromScheduleEnv = await Test.createTestingModule({
      imports: [ScheduleModule],
    }).compile();
    try {
      expect(createQueue).toHaveBeenLastCalledWith({
        prefix: "schedule-prefix",
      });
    } finally {
      await fromScheduleEnv.close();
    }

    const overridden = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot({ prefix: "explicit-prefix" })],
    }).compile();
    try {
      expect(createQueue).toHaveBeenLastCalledWith({
        prefix: "explicit-prefix",
      });
    } finally {
      await overridden.close();
    }
  });
});
