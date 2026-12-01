import type { FilterObject } from "../types/filter-object.type.js";

/**
 * Returns combined filter preserving duplicate field constraints with `$and`.
 * @param clauses - Filter clauses to combine.
 * @returns Combined filter preserving duplicate field constraints with `$and`.
 */
export function combine(clauses: FilterObject[]): FilterObject {
  const keys = clauses.flatMap((clause) => Object.keys(clause));
  return new Set(keys).size === keys.length
    ? Object.assign({}, ...clauses)
    : { $and: clauses };
}
