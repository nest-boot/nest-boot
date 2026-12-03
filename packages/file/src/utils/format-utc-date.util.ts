/**
 * Formats a date as a UTC `YYYY/MM/DD` directory prefix.
 * @param date - Timestamp to format.
 * @returns UTC date path segments.
 */
export function formatUtcDate(date: Date): string {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}/${month}/${day}`;
}
