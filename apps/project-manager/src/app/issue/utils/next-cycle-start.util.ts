import { addCycleDays } from './add-cycle-days.util.js';

/**
 * Finds the first matching local weekday on or after a calendar day.
 * @param day - Earliest possible start date.
 * @param weekday - Sunday (0) through Saturday (6).
 * @returns ISO calendar date independent of elapsed hours and DST.
 */
export function nextCycleStart(day: string, weekday: number): string {
  return addCycleDays(day, (weekday - new Date(day).getUTCDay() + 7) % 7);
}
