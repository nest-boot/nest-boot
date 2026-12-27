import type { DataFilterItemBaseProps } from "./data-filter-item-base-props.js";
import type { DataFilterCheckboxOperator } from "./data-filter-checkbox-operator.js";

export interface DataFilterItemCheckboxProps extends DataFilterItemBaseProps<
  boolean | null,
  DataFilterCheckboxOperator
> {
  type: "checkbox";
  checkedLabel?: string;
  uncheckedLabel?: string;
}
