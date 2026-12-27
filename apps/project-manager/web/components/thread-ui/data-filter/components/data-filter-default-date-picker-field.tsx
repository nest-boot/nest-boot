import { Calendar } from "@/components/thread-ui/calendar/index.js";
import {
  getDataFilterDate,
  getDataFilterDateDisabled,
  getDataFilterDateRange,
  getDataFilterDateRangeValue,
  getDataFilterDateValue,
} from "../utils/index.js";
import type { FC } from "react";

import type {
  DataFilterDatePickerBetweenValue,
  DataFilterItemDatePickerProps,
  DataFilterOperator,
} from "../types/index.js";

type DataFilterDefaultDatePickerFieldValue =
  | DataFilterDatePickerBetweenValue
  | Date
  | string
  | undefined;

interface DataFilterDefaultDatePickerFieldProps {
  item: DataFilterItemDatePickerProps;
  operator: DataFilterOperator;
  value: DataFilterDefaultDatePickerFieldValue;
  onChange: (value: DataFilterDefaultDatePickerFieldValue) => void;
}

export const DataFilterDefaultDatePickerField: FC<
  DataFilterDefaultDatePickerFieldProps
> = ({ item, operator, value, onChange }) => {
  const selected = getDataFilterDate(value);
  const disabled = getDataFilterDateDisabled({
    min: item.min,
    max: item.max,
  });

  if (operator === "$between") {
    const [from, to] = getDataFilterDateRange(value);
    const selectedRange = {
      from,
      to,
    };

    return (
      <Calendar
        className="p-0"
        defaultMonth={selectedRange.from ?? selectedRange.to}
        disabled={disabled}
        mode="range"
        selected={selectedRange}
        onSelect={(dateRange) => {
          onChange(getDataFilterDateRangeValue(dateRange));
        }}
      />
    );
  }

  return (
    <Calendar
      className="p-0"
      defaultMonth={selected}
      disabled={disabled}
      mode="single"
      selected={selected}
      onSelect={(date) => {
        onChange(getDataFilterDateValue(date));
      }}
    />
  );
};
