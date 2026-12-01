import { dayStart } from "./day-start.util.js";

/**
 * Returns iSO timestamp for the start of the following client calendar day.
 * @param value - Value to inspect or transform.
 * @param timezoneOffset - Client timezone offset in minutes.
 * @returns ISO timestamp for the start of the following client calendar day.
 */
export function nextDayStart(value: string, timezoneOffset: number): string {
  const date = dayStart(value, timezoneOffset);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}
