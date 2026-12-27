import type { DataFilterItemBaseProps } from "./data-filter-item-base-props.js";
import type {
  DataFilterResolveSelectedOptions,
  DataFilterSelectOptions,
} from "./data-filter-select-options.js";
import type { DataFilterSelectOperator } from "./data-filter-select-operator.js";

export interface DataFilterItemSelectProps extends DataFilterItemBaseProps<
  Array<string> | null,
  DataFilterSelectOperator
> {
  type: "select";
  options: DataFilterSelectOptions;
  resolveSelectedOptions?: DataFilterResolveSelectedOptions;
  placeholder?: string;
}
