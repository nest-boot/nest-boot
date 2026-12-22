import "reflect-metadata";

import { Logger } from "@nestjs/common";
import { DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { Cron } from "./decorators/cron.decorator.js";
import { Interval } from "./decorators/interval.decorator.js";
import { RunScheduleJob } from "./jobs/run-schedule.job.js";
import { ScheduleRegistry } from "./schedule.registry.js";

describe("ScheduleRegistry", () => {
  class ControllerSchedules {
    calls: string[] = [];

    @Cron("*/5 * * * *", {
      attempts: 2,
      timezone: "Asia/Shanghai",
    })
    async syncUsers() {
      await Promise.resolve();
      this.calls.push("syncUsers");
    }

    undecorated() {
      return undefined;
    }
  }

  class ProviderSchedules {
    calls: string[] = [];

    @Interval("1000", {
      removeOnComplete: true,
    })
    async refreshCache() {
      await Promise.resolve();
      this.calls.push("refreshCache");
    }
  }

  const createRegistry = async (
    controller = new ControllerSchedules(),
    provider = new ProviderSchedules(),
    schedulers: {
      key: string;
      name: string;
      pattern?: string;
      every?: number;
    }[] = [],
  ) => {
    const queue = {
      getJobSchedulers: vi.fn().mockResolvedValue(schedulers),
      removeJobScheduler: vi.fn().mockResolvedValue(undefined),
    };
    const upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
    const reflector = {
      get: vi.fn((key: string, handler: (...args: never[]) => unknown) =>
        Reflect.getMetadata(key, handler),
      ),
    };
    const discoveryService = {
      getControllers: vi.fn(() => [
        {
          instance: controller,
        },
        {
          instance: null,
        },
      ]),
      getProviders: vi.fn(() => [
        {
          instance: provider,
        },
        {
          instance: undefined,
        },
      ]),
    };
    const metadataScanner = {
      getAllMethodNames: vi.fn((prototype: object) =>
        Object.getOwnPropertyNames(prototype).filter(
          (key) => key !== "constructor",
        ),
      ),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        ScheduleRegistry,
        {
          provide: RunScheduleJob,
          useValue: { queue, upsertJobScheduler },
        },
        {
          provide: Reflector,
          useValue: reflector,
        },
        {
          provide: DiscoveryService,
          useValue: discoveryService,
        },
        {
          provide: MetadataScanner,
          useValue: metadataScanner,
        },
      ],
    }).compile();
    const registry = moduleRef.get(ScheduleRegistry);

    vi.spyOn((registry as any).logger, "log").mockImplementation(vi.fn());

    return {
      controller,
      moduleRef,
      discoveryService,
      metadataScanner,
      provider,
      upsertJobScheduler,
      queue,
      reflector,
      registry,
    };
  };

  beforeEach(() => {
    vi.spyOn(Logger.prototype, "log").mockImplementation(vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("registers schedules when the Nest application initializes", async () => {
    const { queue, upsertJobScheduler, moduleRef } = await createRegistry();
    try {
      await moduleRef.init();
      expect(queue.getJobSchedulers).toHaveBeenCalledOnce();
      expect(upsertJobScheduler).toHaveBeenCalledTimes(2);
    } finally {
      await moduleRef.close();
    }
  });

  it("propagates Redis schedule registration errors", async () => {
    const { queue, registry, moduleRef } = await createRegistry();
    try {
      const failure = new Error("Redis unavailable");
      queue.getJobSchedulers.mockRejectedValue(failure);
      await expect(registry.onApplicationBootstrap()).rejects.toBe(failure);
    } finally {
      await moduleRef.close();
    }
  });
  it("should discover decorated methods, clean stale schedulers, and register schedules", async () => {
    const { controller, queue, upsertJobScheduler, registry, moduleRef } =
      await createRegistry(undefined, undefined, [
        {
          key: "Old.cron",
          name: "run",
          pattern: "0 0 * * *",
        },
        {
          key: "Old.interval",
          name: "run",
          every: 5000,
        },
        {
          key: "ControllerSchedules.syncUsers",
          name: "run",
          pattern: "*/5 * * * *",
        },
      ]);

    try {
      await registry.register();
      await registry.get("ControllerSchedules.syncUsers")?.handler();

      expect(controller.calls).toEqual(["syncUsers"]);
      expect(queue.removeJobScheduler).toHaveBeenCalledTimes(2);
      expect(queue.removeJobScheduler).toHaveBeenCalledWith("Old.cron");
      expect(queue.removeJobScheduler).toHaveBeenCalledWith("Old.interval");
      expect(upsertJobScheduler).toHaveBeenCalledWith(
        "ControllerSchedules.syncUsers",
        {
          pattern: "*/5 * * * *",
          tz: "Asia/Shanghai",
        },
        { name: "ControllerSchedules.syncUsers" },
        { attempts: 2 },
      );
      expect(upsertJobScheduler).toHaveBeenCalledWith(
        "ProviderSchedules.refreshCache",
        {
          every: 1000,
          tz: "UTC",
        },
        { name: "ProviderSchedules.refreshCache" },
        { removeOnComplete: true },
      );
    } finally {
      await moduleRef.close();
    }
  });
});
