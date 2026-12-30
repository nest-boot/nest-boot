/**
 * @param offset - UTC minus local time, in minutes, as sent by the browser.
 * @returns The signed ISO 8601 offset for local timestamps, e.g. +05:45.
 */
export function formatTimezoneOffset(offset: number): string {
  const minutes = Math.abs(offset);
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  return `${offset > 0 ? "-" : "+"}${hours}:${String(minutes % 60).padStart(2, "0")}`;
}
