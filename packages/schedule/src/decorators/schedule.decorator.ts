import { SetMetadata } from "@nestjs/common";

import type { ScheduleOptions } from "../interfaces/schedule-options.interface.js";
import { SCHEDULE_METADATA_KEY } from "../schedule.constants.js";

/**
 * Decorator that registers a method as a scheduled job.
 * @param options - Schedule configuration (type, value, timezone, etc.)
 * @returns Method decorator
 */
export const Schedule =
  (options: ScheduleOptions) =>
  <T>(
    target: object,
    propertyKey: string,
    descriptor: TypedPropertyDescriptor<T>,
  ) => {
    SetMetadata<string, ScheduleOptions>(SCHEDULE_METADATA_KEY, options)(
      target,
      propertyKey,
      descriptor,
    );
  };
