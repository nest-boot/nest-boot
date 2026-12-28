import { isEqual } from "lodash-es";
import { useState } from "react";

// Conditional render-time state keeps committed comparisons isolated from an
// interrupted render, without mutating refs or adding an extra effect cycle.
export function useStableSearchValue<Value>(value: Value): Value {
  const [stable, setStable] = useState(() => value);
  if (!isEqual(stable, value)) {
    setStable(() => value);
    return value;
  }
  return stable;
}
