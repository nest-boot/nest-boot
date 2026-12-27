import { getDataFilterBetweenValue } from "./get-data-filter-between-value.js";
import type {
  DataFilterConditionValue,
  DataFilterOperator,
} from "../types/index.js";

export const createDataFilterCondition = (
  operator: DataFilterOperator,
  value: unknown,
): DataFilterConditionValue => {
  if (operator === "$between") {
    const range = getDataFilterBetweenValue(value);

    return {
      $between: range,
    };
  }

  return {
    [operator]: value,
  };
};
