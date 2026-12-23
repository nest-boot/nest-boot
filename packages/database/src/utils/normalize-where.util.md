# `normalizeWhere`

`normalizeWhere(where, em.getMetadata(Ticket))` returns a MikroORM predicate without changing the input. Normalize the final predicate once and reuse the result for batch matching and execution.

```ts
const where = {
  $and: [
    { visible: true },
    { visible: { $eq: true } },
    { $and: [{ priority: { $gte: 1 } }, { priority: { $gt: 1, $lt: 9 } }] },
  ],
};

normalizeWhere(where, em.getMetadata(Ticket));
// { visible: true, priority: { $gt: 1, $lt: 9 } }
```

- Flatten standalone nonempty `$and` groups. Combine mapped scalar fields and deduplicate equal string, boolean and finite number values.
- Keep the tightest finite lower and upper bounds on number fields. Strict comparisons win ties.
- Fold a standalone `$or` into `$in` when every branch compares the same scalar field to a supported value directly or with `$eq`.
- Intersect explicit `$in` lists on the same field. Deduplicate and sort the result for batching. An empty intersection stays `$in: []` and matches no rows.
- Accept safe integers on integer columns, booleans and plain text or varchar strings. Keep lists containing nulls, custom collations or mixed types unchanged.
- On UUID columns, `normalizeUuid` lowercases standard UUIDs for direct values, `$eq`, `$in` and shorthand lists. Leave nonstandard or invalid UUIDs to PostgreSQL. Text comparisons remain case-sensitive.
- Fold mapped fields independently. A sibling such as `name: { $ne: "archived" }` stays intact while `id` is normalized. Leave other logical alternatives, raw SQL and unmapped expressions intact.
- Keep conflicting equalities and mixed comparisons on the same field as separate `$and` clauses. Leave empty ranges to the database.

## TODO

- [x] Measured parent counts across PostgreSQL's JIT threshold. Keep batching uncapped here because the threshold depends on the plan and available indexes.
- [x] Verify `$in` intersections, empty results and nullable lists against MikroORM.
