const DURATION_UNITS: Record<string, number> = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

const MAX_TIMER_MS = 2 ** 31 - 1;
const DURATION_PATTERN = /^(\d+(?:\.\d+)?)([a-z]+)$/;

/**
 * Converts a millisecond number or duration string (such as `"300ms"` or `"2s"`) into milliseconds.
 * @param duration - Duration in milliseconds or human-readable unit string.
 * @param name - Parameter label used in validation errors.
 * @param enforceTimerMax - Whether to enforce Node.js 32-bit signed timer bounds.
 * @returns Parsed duration in milliseconds.
 */
export function parseDurationMs(
  duration: number | string,
  name: string,
  enforceTimerMax = true,
): number {
  let ms: number;
  if (typeof duration === "number") {
    ms = duration;
  } else {
    const match = DURATION_PATTERN.exec(duration);
    const unit = match?.[2];
    if (!match || !unit || !Object.hasOwn(DURATION_UNITS, unit)) {
      throw new Error(
        `${name}: Invalid duration "${duration}". Use milliseconds or a string such as "300ms", "2s" or "15m".`,
      );
    }
    ms = Math.round(Number(match[1]) * DURATION_UNITS[unit]);
  }

  if (enforceTimerMax) {
    if (!Number.isInteger(ms) || ms < 0 || ms > MAX_TIMER_MS) {
      throw new Error(
        `${name} must be a whole number between 0 and ${MAX_TIMER_MS} milliseconds, got ${ms}`,
      );
    }
  } else if (!Number.isFinite(ms) || ms < 0) {
    throw new Error(`${name} must be 0 or more milliseconds, got ${ms}`);
  }

  return ms;
}
