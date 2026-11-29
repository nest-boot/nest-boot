/**
 * Creates repeatable, ordered UUIDv7 fixture values.
 * @param n - Numeric suffix for this test row.
 * @returns A UUID with the given suffix.
 */
export function fixtureId(n: number): string {
  return `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
}
