import { createFilter } from "./create-filter.util.js";
import { intersectConnectionFilters } from "./intersect-connection-filters.util.js";

it("intersects public predicates before field replacement and validates the complete filter", () => {
  const { Filter } = createFilter<{ priority: number }>(
    "Ranked",
    new Map([
      ["rank", { field: "rank", type: "number", replacement: "priority" }],
    ]),
    { maxDepth: 1, maxConditions: 20, maxOrBranches: 5, maxArrayLength: 100 },
  );
  expect(() => intersectConnectionFilters(Filter, { retired: 1 })).toThrow();
  const saved = { rank: { $gte: 1 } };
  expect(intersectConnectionFilters(Filter, saved)).toEqual(
    Filter.coerceInputValue(saved),
  );
  const requested = { rank: { $lt: 4 } };
  const combined = intersectConnectionFilters(
    Filter,
    saved,
    Filter.coerceInputValue(requested),
  );
  expect(combined).toEqual({
    $and: [{ priority: { $gte: 1 } }, { priority: { $lt: 4 } }],
  });
  expect(() => intersectConnectionFilters(Filter, saved, combined)).toThrow();
});
