import type { DataFilterOperator } from "./data-filter-operator.js";

export type DataFilterConditionValue = Partial<
  Record<DataFilterOperator, unknown>
>;
