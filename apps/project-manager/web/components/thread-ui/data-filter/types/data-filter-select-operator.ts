import type { DataFilterInOperator } from "./data-filter-in-operator.js";
import type { DataFilterNotInOperator } from "./data-filter-not-in-operator.js";

export type DataFilterSelectOperator =
  | DataFilterInOperator
  | DataFilterNotInOperator;
