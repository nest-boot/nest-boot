import type { DataFilterItemBaseProps } from "./data-filter-item-base-props.js";
import type { DataFilterNumberInputBetweenValue } from "./data-filter-number-input-between-value.js";
import type { DataFilterNumberInputOperator } from "./data-filter-number-input-operator.js";

export interface DataFilterItemNumberInputProps extends DataFilterItemBaseProps<
  DataFilterNumberInputBetweenValue | number | null,
  DataFilterNumberInputOperator
> {
  type: "number-input";
  min?: number;
  max?: number;
  step?: number;
  decimalScale?: number;
  fixedDecimalScale?: boolean;
  placeholder?: string;
}
