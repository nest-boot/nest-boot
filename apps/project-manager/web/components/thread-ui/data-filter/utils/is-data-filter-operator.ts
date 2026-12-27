import { dataFilterAllOperators } from "./data-filter-all-operators.js";
import type { DataFilterOperator } from "../types/index.js";

export const isDataFilterOperator = (
  value: string,
): value is DataFilterOperator => {
  return dataFilterAllOperators.includes(value as DataFilterOperator);
};
