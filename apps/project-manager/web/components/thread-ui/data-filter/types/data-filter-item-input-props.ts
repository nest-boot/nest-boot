import type { DataFilterItemBaseProps } from "./data-filter-item-base-props.js";
import type { DataFilterInputOperator } from "./data-filter-input-operator.js";

export interface DataFilterItemInputProps extends DataFilterItemBaseProps<
  string | null,
  DataFilterInputOperator
> {
  type: "input";
  maxLength?: number;
  placeholder?: string;
}
