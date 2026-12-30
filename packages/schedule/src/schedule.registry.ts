import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from "@nestjs/common";
import { DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core";

import type { ScheduleOptions } from "./interfaces/schedule-options.interface.js";
import { RunScheduleJob } from "./jobs/run-schedule.job.js";
import { SCHEDULE_METADATA_KEY } from "./schedule.constants.js";

/**
 * Registry that discovers and manages scheduled jobs during application startup.
 *
 * Scans all controllers and providers for methods decorated with
 * {@link Schedule}, {@link Cron}, or {@link Interval}, then registers
 * them with the queue. Removes stale schedulers that are no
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
   * @param runScheduleJob - Job that invokes each scheduled method
   * @param reflector - NestJS reflector for reading decorator metadata
   * @param discoveryService - NestJS discovery service for scanning providers
   * @param metadataScanner - Scanner for extracting method metadata
   */
  constructor(
    private readonly runScheduleJob: RunScheduleJob,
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

  /** Synchronizes the queue with all currently declared schedules. */
  async register(): Promise<void> {
    this.discoverySchedules();
    const { queue } = this.runScheduleJob;
    for (const id of await queue.getJobSchedulerIds()) {
      if (!this.schedules.has(id)) {
        await queue.removeJobScheduler(id);
        this.logger.log(`Removed schedule ${id}`);
      }
    }
    for (const [name, { options }] of this.schedules) {
      await this.runScheduleJob.schedule(name, options, { name });
      this.logger.log(
        `Registered {${name}, ${options.type}, ${String(options.value)}}`,
      );
    }
  }
}
