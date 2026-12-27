import type { DataFilterEqualityOperator } from "./data-filter-equality-operator.js";
import type { DataFilterFullTextOperator } from "./data-filter-full-text-operator.js";

export type DataFilterInputOperator =
  | DataFilterEqualityOperator
  | DataFilterFullTextOperator;
