import { formatDataFilterDateValue } from "./data-filter-date-value.js";
import { formatRenderValue } from "./format-render-value.js";
import { getDataFilterBetweenValue } from "./get-data-filter-between-value.js";
import { isEmpty } from "./is-empty.js";
import type {
  DataFilterField,
  DataFilterOperator,
  DataFilterSelectOption,
} from "../types/index.js";

export const getDataFilterDefaultRenderValue = ({
  checkedLabel,
  field,
  item,
  operator,
  selectOptionCache,
  uncheckedLabel,
  value,
}: {
  checkedLabel: string;
  field: string;
  item: DataFilterField;
  operator: DataFilterOperator;
  selectOptionCache?: Record<string, DataFilterSelectOption>;
  uncheckedLabel: string;
  value: unknown;
}): unknown => {
  if (item.type === "date-picker" || item.type === "datetime-picker") {
    const format = (input: unknown) =>
      formatDataFilterDateValue(input, item.type === "datetime-picker");
    if (operator !== "$between") return format(value);
    return getDataFilterBetweenValue(value)
      .map(format)
      .filter((rangeValue) => !isEmpty(rangeValue))
      .join(" - ");
  }

  if (item.type === "checkbox") {
    if (value === true) {
      return item.checkedLabel ?? checkedLabel;
    }

    if (value === false) {
      return item.uncheckedLabel ?? uncheckedLabel;
    }
  }

  if (item.type === "number-input" && operator === "$between") {
    return getDataFilterBetweenValue(value)
      .filter((rangeValue) => !isEmpty(rangeValue))
      .join(" - ");
  }

  if (item.type === "select") {
    const values = Array.isArray(value) ? value : [value];
    const options = Array.isArray(item.options) ? item.options : [];

    return values
      .map((optionValue) => {
        const cachedOption =
          typeof optionValue === "string"
            ? selectOptionCache?.[optionValue]
            : undefined;

        return (
          options.find((option) => option.value === optionValue)?.label ??
          cachedOption?.label ??
          optionValue
        );
      })
      .join(", ");
  }

  return formatRenderValue({
    [field]: value,
  })[field];
};
