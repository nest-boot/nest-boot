import type { ScheduleOptions } from "../interfaces/schedule-options.interface.js";
import { Schedule } from "./schedule.decorator.js";

/**
 * Decorator that registers a method as an interval-scheduled job.
 * @param value - Interval in milliseconds
 * @param options - Additional schedule options
 * @returns Method decorator
 */
export const Interval = (
  value: number | string,
  options?: Omit<ScheduleOptions, "type" | "value">,
) =>
  Schedule({
    type: "interval",
    value,
    ...(options ?? {}),
  });
