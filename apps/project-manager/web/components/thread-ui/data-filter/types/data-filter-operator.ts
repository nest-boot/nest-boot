import type { DataFilterBetweenOperator } from "./data-filter-between-operator.js";
import type { DataFilterComparisonOperator } from "./data-filter-comparison-operator.js";
import type { DataFilterEqualityOperator } from "./data-filter-equality-operator.js";
import type { DataFilterFullTextOperator } from "./data-filter-full-text-operator.js";
import type { DataFilterInOperator } from "./data-filter-in-operator.js";
import type { DataFilterNotInOperator } from "./data-filter-not-in-operator.js";

export type DataFilterOperator =
  | DataFilterEqualityOperator
  | DataFilterComparisonOperator
  | DataFilterBetweenOperator
  | DataFilterFullTextOperator
  | DataFilterInOperator
  | DataFilterNotInOperator;
