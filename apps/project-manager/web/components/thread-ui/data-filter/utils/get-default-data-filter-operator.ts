import { getDataFilterOperators } from "./get-data-filter-operators.js";
import type { DataFilterField, DataFilterOperator } from "../types/index.js";

export const getDefaultDataFilterOperator = (
  item: DataFilterField,
): DataFilterOperator => {
  return item.defaultOperator ?? getDataFilterOperators(item)[0] ?? "$eq";
};
