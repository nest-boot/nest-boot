import type { DataFilterBetweenOperator } from "./data-filter-between-operator.js";
import type { DataFilterComparisonOperator } from "./data-filter-comparison-operator.js";
import type { DataFilterEqualityOperator } from "./data-filter-equality-operator.js";

export type DataFilterNumberInputOperator =
  | DataFilterEqualityOperator
  | DataFilterComparisonOperator
  | DataFilterBetweenOperator;
