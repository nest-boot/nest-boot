import type { DataFilterSortValue } from "./data-filter-sort-value.js";

export interface DataFilterSortOptions extends DataFilterSortValue {
  fieldLabel: string;
  directionLabel: string;
  disabled?: boolean;
}
