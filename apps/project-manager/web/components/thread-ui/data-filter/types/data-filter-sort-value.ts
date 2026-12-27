import type { DataFilterSortDirection } from "./data-filter-sort-direction.js";

export interface DataFilterSortValue {
  field: string;
  direction: DataFilterSortDirection;
}
