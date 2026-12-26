/**
 * Steps through calendar dates without adding elapsed hours across DST boundaries.
 * @param day - ISO calendar date.
 * @param days - Number of calendar days to add.
 * @returns Shifted ISO calendar date.
 */
export function addCycleDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
