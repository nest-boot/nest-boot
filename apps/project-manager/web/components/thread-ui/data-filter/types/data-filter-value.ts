import type { DataFilterSortValue } from "./data-filter-sort-value.js";

export interface DataFilterValue {
  query: string;
  /** Visible optional columns in display order. Omit to use the list defaults. */
  columns?: Array<string>;
  orderBy?: DataFilterSortValue;
  filter: Record<string, unknown>;
}
