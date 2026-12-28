export interface TimeParts {
  hours: number;
  minutes: number;
  seconds: number;
}

export interface TimeSteps {
  hourStep?: number;
  minuteStep?: number;
  secondStep?: number;
}

export type TimePeriod = "am" | "pm";

export const padTimeUnit = (value: number): string =>
  String(value).padStart(2, "0");

export const parseTimeValue = (value?: string): TimeParts | undefined => {
  if (!value) {
    return undefined;
  }

  const match = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    return undefined;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] !== undefined ? Number(match[3]) : 0;

  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return undefined;
  }

  return { hours, minutes, seconds };
};

export const formatTimeValue = (
  parts: TimeParts,
  showSeconds = true,
): string => {
  const base = `${padTimeUnit(parts.hours)}:${padTimeUnit(parts.minutes)}`;
  return showSeconds ? `${base}:${padTimeUnit(parts.seconds)}` : base;
};

export const getCurrentTimeParts = (showSeconds = true): TimeParts => {
  const now = new Date();
  return {
    hours: now.getHours(),
    minutes: now.getMinutes(),
    seconds: showSeconds ? now.getSeconds() : 0,
  };
};

export const getCurrentTimeValue = (showSeconds = true): string =>
  formatTimeValue(getCurrentTimeParts(showSeconds), showSeconds);

export const timePartsToSeconds = (parts: TimeParts): number =>
  parts.hours * 3600 + parts.minutes * 60 + parts.seconds;

export const secondsToTimeParts = (totalSeconds: number): TimeParts => {
  const clamped = Math.max(0, Math.min(86399, Math.floor(totalSeconds)));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return { hours, minutes, seconds };
};

const getSafeStep = (step = 1): number =>
  Number.isFinite(step) ? Math.max(1, Math.floor(step)) : 1;

const getEffectiveBounds = (
  min?: TimeParts,
  max?: TimeParts,
  showSeconds = true,
) => {
  const rawMin = min ? timePartsToSeconds(min) : 0;
  const rawMax = max ? timePartsToSeconds(max) : 86399;
  const minSec = showSeconds ? rawMin : Math.ceil(rawMin / 60) * 60;
  const maxSec = showSeconds ? rawMax : Math.floor(rawMax / 60) * 60;
  return { minSec, maxSec, empty: minSec > maxSec || minSec > 86399 };
};

export const isTimeInRange = (
  parts: TimeParts,
  min?: TimeParts,
  max?: TimeParts,
  showSeconds = true,
): boolean => {
  const { minSec, maxSec, empty } = getEffectiveBounds(min, max, showSeconds);
  if (empty) {
    return false;
  }
  const value = showSeconds
    ? timePartsToSeconds(parts)
    : parts.hours * 3600 + parts.minutes * 60;
  return value >= minSec && value <= maxSec;
};

export const buildTimeRange = (max: number, step = 1): Array<number> => {
  const safeStep = getSafeStep(step);
  const values: Array<number> = [];

  for (let current = 0; current < max; current += safeStep) {
    values.push(current);
  }

  return values;
};

export const buildHourOptions = (
  use12Hours: boolean,
  step = 1,
): Array<number> => {
  if (!use12Hours) {
    return buildTimeRange(24, step);
  }

  return buildTimeRange(12, step).map((hour) => (hour === 0 ? 12 : hour));
};

export const isSecondDisabled = (
  hour24: number,
  minute: number,
  second: number,
  min?: TimeParts,
  max?: TimeParts,
): boolean => {
  const { minSec, maxSec, empty } = getEffectiveBounds(min, max, true);
  if (empty) {
    return true;
  }
  const value = hour24 * 3600 + minute * 60 + second;
  return value < minSec || value > maxSec;
};

export const isMinuteDisabled = (
  hour24: number,
  minute: number,
  min?: TimeParts,
  max?: TimeParts,
  showSeconds = true,
  secondStep = 1,
): boolean => {
  const { minSec, maxSec, empty } = getEffectiveBounds(min, max, showSeconds);
  if (empty) {
    return true;
  }
  const base = hour24 * 3600 + minute * 60;
  if (!showSeconds) {
    return base < minSec || base > maxSec;
  }
  const step = getSafeStep(secondStep);
  const firstCandidate =
    base >= minSec ? base : base + Math.ceil((minSec - base) / step) * step;
  return firstCandidate >= base + 60 || firstCandidate > maxSec;
};

export const isHourDisabled = (
  hour24: number,
  min?: TimeParts,
  max?: TimeParts,
  showSeconds = true,
  minuteStep = 1,
  secondStep = 1,
): boolean => {
  const { empty } = getEffectiveBounds(min, max, showSeconds);
  if (empty) {
    return true;
  }
  const minutes = buildTimeRange(60, minuteStep);
  return !minutes.some(
    (minute) =>
      !isMinuteDisabled(hour24, minute, min, max, showSeconds, secondStep),
  );
};

export const isPeriodDisabled = (
  period: TimePeriod,
  min?: TimeParts,
  max?: TimeParts,
  showSeconds = true,
  hourStep = 1,
  minuteStep = 1,
  secondStep = 1,
): boolean => {
  const hours = buildHourOptions(true, hourStep).map((hour12) =>
    to24Hour(hour12, period),
  );
  return !hours.some(
    (hour24) =>
      !isHourDisabled(hour24, min, max, showSeconds, minuteStep, secondStep),
  );
};

export const clampTimeParts = (
  parts: TimeParts,
  min?: TimeParts,
  max?: TimeParts,
  showSeconds = true,
  steps?: TimeSteps,
): TimeParts => {
  const { minSec, maxSec, empty } = getEffectiveBounds(min, max, showSeconds);
  const normalized = showSeconds ? parts : { ...parts, seconds: 0 };
  if (empty) {
    return normalized;
  }

  const minuteStep = getSafeStep(steps?.minuteStep);
  const secondStep = showSeconds ? getSafeStep(steps?.secondStep) : 60;
  const targetSec = Math.max(
    minSec,
    Math.min(maxSec, timePartsToSeconds(normalized)),
  );

  // Pick the nearest valid displayed option within [minSec, maxSec]
  // preferring the requested hour first when that hour has valid options.
  const hourCandidates = !isHourDisabled(
    normalized.hours,
    min,
    max,
    showSeconds,
    minuteStep,
    secondStep,
  )
    ? [normalized.hours]
    : buildTimeRange(24, steps?.hourStep).filter(
        (hour) =>
          !isHourDisabled(hour, min, max, showSeconds, minuteStep, secondStep),
      );

  let bestSec: number | undefined;
  let bestDist = Infinity;

  for (const hour of hourCandidates) {
    const minutes = buildTimeRange(60, minuteStep);
    for (const minute of minutes) {
      if (isMinuteDisabled(hour, minute, min, max, showSeconds, secondStep)) {
        continue;
      }
      const base = hour * 3600 + minute * 60;
      if (!showSeconds) {
        const dist = Math.abs(base - targetSec);
        if (dist < bestDist) {
          bestDist = dist;
          bestSec = base;
        }
        continue;
      }

      const clampedSecondTarget = Math.max(
        Math.max(base, minSec),
        Math.min(Math.min(base + 59, maxSec), targetSec),
      );
      const offset = clampedSecondTarget - base;
      const lower = base + Math.floor(offset / secondStep) * secondStep;
      const upper = base + Math.ceil(offset / secondStep) * secondStep;

      for (const candidate of [lower, upper]) {
        if (
          candidate >= base &&
          candidate < base + 60 &&
          candidate >= minSec &&
          candidate <= maxSec
        ) {
          const dist = Math.abs(candidate - targetSec);
          if (dist < bestDist) {
            bestDist = dist;
            bestSec = candidate;
          }
        }
      }
    }
  }

  if (bestSec === undefined) {
    const result = secondsToTimeParts(targetSec);
    return showSeconds ? result : { ...result, seconds: 0 };
  }

  const result = secondsToTimeParts(bestSec);
  return showSeconds ? result : { ...result, seconds: 0 };
};

export const to12Hour = (
  hour24: number,
): { hour12: number; period: TimePeriod } => {
  if (hour24 === 0) {
    return { hour12: 12, period: "am" };
  }
  if (hour24 < 12) {
    return { hour12: hour24, period: "am" };
  }
  if (hour24 === 12) {
    return { hour12: 12, period: "pm" };
  }
  return { hour12: hour24 - 12, period: "pm" };
};

export const to24Hour = (hour12: number, period: TimePeriod): number => {
  const normalized = hour12 % 12;
  return period === "pm" ? normalized + 12 : normalized;
};
