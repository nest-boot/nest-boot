/**
 * Maps a validated estimate to a workspace level.
 * @param value - Numeric input from the issue mutation.
 * @param scale - Ascending selectable levels.
 * @returns The closest level, preferring the larger on ties, or the input when disabled.
 */
export function nearestEstimate(value: number, scale: readonly number[]) {
  if (!scale.length) {
    return value;
  }
  return scale.reduce((best, point) =>
    Math.abs(value - point) <= Math.abs(value - best) ? point : best,
  );
}
