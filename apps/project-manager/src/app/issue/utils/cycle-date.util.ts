import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * Converts an instant to local time or interprets a calendar day as local midnight.
 * @param zone - Workspace IANA timezone.
 * @param value - An instant or an ISO calendar date.
 * @returns A date in the workspace timezone.
 */
export function cycleDate(
  zone: string,
  value: Date | string = new Date(),
): dayjs.Dayjs {
  return typeof value === 'string'
    ? dayjs.tz(value, zone)
    : dayjs(value).tz(zone);
}
