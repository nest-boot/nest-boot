/**
 * Returns uTC instant corresponding to the start of the client's calendar day.
 * @param value - Value to inspect or transform.
 * @param timezoneOffset - Client timezone offset in minutes.
 * @returns UTC instant corresponding to the start of the client's calendar day.
 */
export function dayStart(value: string, timezoneOffset: number): Date {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts) {
    throw new RangeError("Expected a YYYY-MM-DD date");
  }
  const year = Number(parts[1]);
  const month = Number(parts[2]) - 1;
  const day = Number(parts[3]);
  const date = new Date(0);
  // setUTCFullYear preserves years 0–99, unlike the multi-argument constructor.
  date.setUTCFullYear(year, month, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError("Invalid calendar date");
  }
  // getTimezoneOffset() is UTC minus local time, in minutes.
  date.setUTCMinutes(timezoneOffset);
  return date;
}
