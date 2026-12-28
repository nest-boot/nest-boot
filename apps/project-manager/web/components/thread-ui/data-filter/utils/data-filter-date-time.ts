import dayjs from "dayjs";
import { getDataFilterDate } from "./data-filter-date-value.js";
import type { DataFilterItemDateTimePickerProps } from "../types/index.js";

export interface DateTimeBounds {
  min?: Date;
  max?: Date;
}

// Round inward so no second outside the supplied interval can be selected.
export function dateTimeBounds(
  item: Pick<DataFilterItemDateTimePickerProps, "min" | "max">,
): DateTimeBounds {
  const min = getDataFilterDate(item.min);
  const max = getDataFilterDate(item.max);
  return {
    min: min && new Date(Math.ceil(min.getTime() / 1000) * 1000),
    max: max && new Date(Math.floor(max.getTime() / 1000) * 1000),
  };
}

export function timeOnDay(date?: Date, day = date) {
  if (!date || !dayjs(date).isSame(day, "day")) return;
  return dayjs(date).format("HH:mm:ss");
}

export function dateTimeValue(
  day: Date | undefined,
  time: string,
  { min, max }: DateTimeBounds,
) {
  if (!day || (min && max && min > max)) return;
  const [hour, minute, second] = time.split(":").map(Number);
  const next = new Date(day);
  next.setHours(hour, minute, second, 0);
  // A skipped local hour must not silently become a different wall time.
  if (timeOnDay(next, day) !== time) return;
  if (min && next < min) return min.toISOString();
  if (max && next > max) return max.toISOString();
  return next.toISOString();
}
