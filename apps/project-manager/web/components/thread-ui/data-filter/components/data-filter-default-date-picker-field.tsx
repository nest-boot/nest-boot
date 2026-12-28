import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Calendar } from "@/components/thread-ui/calendar/index.js";
import {
  getDataFilterDate,
  getDataFilterDateDisabled,
  getDataFilterDateRange,
  getDataFilterDateRangeValue,
  getDataFilterDateValue,
} from "../utils/index.js";
import {
  dateTimeBounds,
  dateTimeValue,
  timeOnDay,
} from "../utils/data-filter-date-time.js";
import { DataFilterTime } from "./data-filter-time.js";
import type { FC } from "react";
import type {
  DataFilterDatePickerBetweenValue,
  DataFilterItemDatePickerProps,
  DataFilterItemDateTimePickerProps,
  DataFilterOperator,
} from "../types/index.js";

type DataFilterDefaultDatePickerFieldValue =
  | DataFilterDatePickerBetweenValue
  | Date
  | string
  | undefined;

interface DataFilterDefaultDatePickerFieldProps {
  item: DataFilterItemDatePickerProps | DataFilterItemDateTimePickerProps;
  operator: DataFilterOperator;
  value: DataFilterDefaultDatePickerFieldValue;
  onChange: (value: DataFilterDefaultDatePickerFieldValue) => void;
}

const styles = tv({
  slots: {
    calendar: "p-0",
    times: "flex gap-2 border-t pt-2 *:flex-1",
  },
})();

export const DataFilterDefaultDatePickerField: FC<
  DataFilterDefaultDatePickerFieldProps
> = ({ item, operator, value, onChange }) => {
  const { t } = useTranslation("thread-ui");
  const withTime = item.type === "datetime-picker";
  const bounds = withTime ? dateTimeBounds(item) : undefined;
  const { min, max } = bounds ?? {};
  const disabled =
    min && max && min > max ? true : getDataFilterDateDisabled(bounds ?? item);
  const today = new Date();
  const month = min && min > today ? min : max && max < today ? max : undefined;

  if (operator === "$between") {
    const [from, to] = getDataFilterDateRange(value);
    return (
      <>
        <Calendar
          resetOnSelect
          className={styles.calendar()}
          defaultMonth={from ?? to ?? month}
          disabled={disabled}
          mode="range"
          selected={{ from, to }}
          onSelect={(range) => {
            if (!bounds) return onChange(getDataFilterDateRangeValue(range));
            const start = dateTimeValue(
              range?.from,
              timeOnDay(from) ?? "00:00:00",
              bounds,
            );
            const end = dateTimeValue(range?.to, timeOnDay(to) ?? "23:59:59", {
              min: getDataFilterDate(start) ?? min,
              max,
            });
            onChange([start, end]);
          }}
        />
        {bounds && (
          <div className={styles.times()}>
            <DataFilterTime
              date={from}
              label={t("dataFilter.startTime")}
              max={to ?? max}
              min={min}
              onChange={(next) => onChange([next, to?.toISOString()])}
            />
            <DataFilterTime
              date={to}
              label={t("dataFilter.endTime")}
              max={max}
              min={from ?? min}
              onChange={(next) => onChange([from?.toISOString(), next])}
            />
          </div>
        )}
      </>
    );
  }

  const selected = getDataFilterDate(value);
  return (
    <>
      <Calendar
        className={styles.calendar()}
        defaultMonth={selected ?? month}
        disabled={disabled}
        mode="single"
        selected={selected}
        onSelect={(date) => {
          onChange(
            bounds
              ? dateTimeValue(date, timeOnDay(selected) ?? "00:00:00", bounds)
              : getDataFilterDateValue(date),
          );
        }}
      />
      {bounds && (
        <div className={styles.times()}>
          <DataFilterTime
            date={selected}
            label={t("dataFilter.time")}
            max={max}
            min={min}
            onChange={onChange}
          />
        </div>
      )}
    </>
  );
};
