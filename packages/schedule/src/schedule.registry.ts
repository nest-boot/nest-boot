import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from "@nestjs/common";
import { DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core";

import type { ScheduleOptions } from "./interfaces/schedule-options.interface.js";
import { SCHEDULE_METADATA_KEY } from "./schedule.module-definition.js";
import { ScheduleQueue } from "./schedule.queue.js";

/**
 * Registry that discovers and manages scheduled jobs during application startup.
 *
 * Scans all controllers and providers for methods decorated with
 * {@link Schedule}, {@link Cron}, or {@link Interval}, then registers
 * them as BullMQ job schedulers. Removes stale schedulers that are no
 * longer defined in the codebase.
 */
@Injectable()
export class ScheduleRegistry implements OnApplicationBootstrap {
  /**
   * Logger instance for the schedule registry.
   * @internal
   */
  private readonly logger = new Logger(ScheduleRegistry.name);

  /**
   * Map of schedule names to their handlers and options.
   * @internal
   */
  private readonly schedules = new Map<
    string,
    {
      /** Handler function bound to the original instance. */
      handler: () => Promise<void>;
      /** Schedule options from the decorator. */
      options: ScheduleOptions;
    }
  >();

  /**
   * Creates a new ScheduleRegistry instance.
   * @param scheduleQueue - BullMQ queue for managing scheduled jobs
   * @param reflector - NestJS reflector for reading decorator metadata
   * @param discoveryService - NestJS discovery service for scanning providers
   * @param metadataScanner - Scanner for extracting method metadata
   */
  constructor(
    private readonly scheduleQueue: ScheduleQueue,
    private readonly reflector: Reflector,
    private readonly discoveryService: DiscoveryService,
    private readonly metadataScanner: MetadataScanner,
  ) {}

  /** Registers schedulers without starting their worker. */
  async onApplicationBootstrap(): Promise<void> {
    await this.register();
  }

  /**
   * Retrieves a registered schedule entry by name.
   * @param name - The schedule identifier (className.methodName)
   * @returns The schedule handler and options, or undefined
   */
  get(name: string) {
    return this.schedules.get(name);
  }

  /**
   * Scans controllers and providers for schedule-decorated methods.
   * @internal
   */
  private discoverySchedules() {
    [
      ...this.discoveryService.getControllers(),
      ...this.discoveryService.getProviders(),
    ].forEach((wrapper) => {
      if (typeof wrapper.instance === "object" && wrapper.instance !== null) {
        const { instance } = wrapper;

        this.metadataScanner
          .getAllMethodNames(Object.getPrototypeOf(instance))
          .forEach((key) => {
            const instanceClassName = instance.constructor.name;

            if (typeof instanceClassName === "string") {
              const options: ScheduleOptions = this.reflector.get(
                SCHEDULE_METADATA_KEY,
                instance[key],
              );

              if (typeof options !== "undefined") {
                this.schedules.set(`${instanceClassName}.${key}`, {
                  handler: instance[key].bind(instance),
                  options,
                });
              }
            }
          });
      }
    });
  }

  /**
   * Removes job schedulers that are no longer defined.
   * @internal
   */
  private async cleanUnregisteredSchedules(): Promise<void> {
    const jobSchedulers = await this.scheduleQueue.getJobSchedulers();

    for (const jobScheduler of jobSchedulers) {
      if (!this.schedules.has(jobScheduler.key)) {
        await this.scheduleQueue.removeJobScheduler(jobScheduler.key);

        this.logger.log(
          `Removed {${jobScheduler.key}, ${jobScheduler.pattern ? "cron" : "interval"}, ${String(jobScheduler.pattern ?? jobScheduler.every)}}`,
        );
      }
    }
  }

  /**
   * Registers all discovered schedules as BullMQ job schedulers.
   * @internal
   */
  private async registerSchedules(): Promise<void> {
    for (const [
      name,
      {
        options: { type, value, timezone, ...jobOptions },
      },
    ] of this.schedules.entries()) {
      await this.scheduleQueue.upsertJobScheduler(
        name,
        {
          tz: timezone ?? "UTC",
          ...(type === "cron"
            ? {
                pattern: value.toString(),
              }
            : {
                every: Number(value),
              }),
        },
        {
          name: "run",
          data: { name },
          opts: jobOptions,
        },
      );

      this.logger.log(`Registered {${name}, ${type}, ${String(value)}}`);
    }
  }

  /** Discovers all scheduled methods and registers them as BullMQ job schedulers. */
  async register(): Promise<void> {
    this.discoverySchedules();
    await this.cleanUnregisteredSchedules();
    await this.registerSchedules();
  }
}
