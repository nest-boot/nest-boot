import type { DataFilterItemCheckboxProps } from "./data-filter-item-checkbox-props.js";
import type {
  DataFilterItemDatePickerProps,
  DataFilterItemDateTimePickerProps,
} from "./data-filter-item-date-picker-props.js";
import type { DataFilterItemInputProps } from "./data-filter-item-input-props.js";
import type { DataFilterItemNumberInputProps } from "./data-filter-item-number-input-props.js";
import type { DataFilterItemSelectProps } from "./data-filter-item-select-props.js";

export type DataFilterField =
  | DataFilterItemInputProps
  | DataFilterItemNumberInputProps
  | DataFilterItemDatePickerProps
  | DataFilterItemDateTimePickerProps
  | DataFilterItemCheckboxProps
  | DataFilterItemSelectProps;
