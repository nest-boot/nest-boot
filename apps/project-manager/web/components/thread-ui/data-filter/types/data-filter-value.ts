import type { DataFilterSortValue } from "./data-filter-sort-value.js";

export interface DataFilterValue {
  query: string;
  orderBy?: DataFilterSortValue;
  filter: Record<string, unknown>;
}
