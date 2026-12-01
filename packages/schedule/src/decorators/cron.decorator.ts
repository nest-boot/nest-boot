import type { ScheduleOptions } from "../interfaces/schedule-options.interface.js";
import { Schedule } from "./schedule.decorator.js";

/**
 * Decorator that registers a method as a cron-scheduled job.
 * @param value - Cron expression (e.g. `"0 * * * *"`)
 * @param options - Additional schedule options (timezone, etc.)
 * @returns Method decorator
 */
export const Cron = (
  value: string,
  options?: Omit<ScheduleOptions, "type" | "value">,
) =>
  Schedule({
    type: "cron",
    value,
    ...(options ?? {}),
  });
