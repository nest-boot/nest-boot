import { dataFilterDefaultCheckboxOperators } from "./data-filter-default-checkbox-operators.js";
import { dataFilterDefaultDatePickerOperators } from "./data-filter-default-date-picker-operators.js";
import { dataFilterDefaultInputOperators } from "./data-filter-default-input-operators.js";
import { dataFilterDefaultNumberInputOperators } from "./data-filter-default-number-input-operators.js";
import { dataFilterDefaultSelectOperators } from "./data-filter-default-select-operators.js";
import type { DataFilterField, DataFilterOperator } from "../types/index.js";

export const getDataFilterOperators = (
  item: DataFilterField,
): Array<DataFilterOperator> => {
  if (item.operators?.length) {
    return [...item.operators];
  }

  if (item.type === "number-input") {
    return [...dataFilterDefaultNumberInputOperators];
  }

  if (item.type === "date-picker" || item.type === "datetime-picker") {
    return [...dataFilterDefaultDatePickerOperators];
  }

  if (item.type === "checkbox") {
    return [...dataFilterDefaultCheckboxOperators];
  }

  if (item.type === "select") {
    return [...dataFilterDefaultSelectOperators];
  }

  return [...dataFilterDefaultInputOperators];
};
