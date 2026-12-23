/**
 * Checks PostgreSQL limits after ISO syntax validation. Relative offsets pass through.
 * @param value - A validated date, timestamp or relative expression.
 * @returns Whether the year is nonzero and the UTC displacement is within ±15:59.
 */
export function isPostgresDateInRange(value: string): boolean {
  return !value.startsWith("0000-") && !/[+-](?:1[6-9]|2\d):/.test(value);
}
