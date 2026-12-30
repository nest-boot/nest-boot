# @nest-boot/graphql-connection

Use `Connection.find` and `Connection.count` for ordinary reads. For a parent collection, use `findByParent` and `countByParent`. Compatible reads share a batch within the current request and database context.

## Dates and timestamps

`search-syntax` returns strings. Connection applies the same `x-timezone` rules to `query` and `filter`. Send an IANA name such as `Asia/Shanghai` or a fixed offset such as `+08:00`. Missing or invalid zones default to the process timezone. A timestamp day runs from local midnight up to the next midnight, exclusive. A year or month in `query` expands to its first and last calendar days.

For scalar fields, `query: "due_date:>=-1d"` and `filter: { due_date: { $gte: "-1d" } }` produce the same parameterized PostgreSQL predicate. Keeping the timezone until SQL execution lets equivalent reads batch. PostgreSQL uses the transaction start time (`now()`) and the caller’s `x-timezone`. On a `date`, `-1d` means yesterday. On a `datetime`, it means 24 hours ago.

For aliases, prefer a string `replacement`. A scalar temporal callback receives resolved comparisons (`ConnectionReplacementArgs<"datetime">` or `ConnectionReplacementArgs<"date">`). Forward operands unchanged, including SQL fragments. A timestamp day emits both `$gte` and `$lt`. Overlapping predicates are combined with `$and`.

Use millisecond precision or coarser for sortable `Date` fields. Startup checks explicit mappings. Verify the physical column separately.

## Predicate normalization

[`normalizeWhere`](../database/src/utils/normalize-where.util.ts) comes from `@nest-boot/database`. The connection combines the cursor, collection conditions, service scope, search and filter before normalization. Parent IDs stay separate for batching.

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
- Fold a standalone `$or` into `$in` when every branch compares the same scalar field to a supported value directly or with `$eq`. Preserve other alternatives.
- Intersect `$in` lists on the same field. Deduplicate and sort the result for batching. An empty intersection stays `$in: []` and matches no rows.
- Accept safe integers on integer columns, booleans and plain text or varchar strings. Keep lists containing nulls, custom collations or mixed types unchanged.
- On UUID columns, `normalizeUuid` lowercases standard UUIDs for direct values, `$eq`, `$in` and shorthand lists. Leave nonstandard or invalid UUIDs to PostgreSQL. Text comparisons remain case-sensitive.
- Fold mapped fields independently. A sibling such as `name: { $ne: "archived" }` stays intact while `id` is normalized. Leave raw SQL and unmapped expressions intact.
- Keep conflicting equalities and mixed comparisons on the same field as separate `$and` clauses. Leave empty ranges to the database.

## TODO

- [ ] Normalize single-value `$in` lists to scalar equality where equivalent so `{ rank: 1 }` and `{ rank: { $in: [1] } }` can batch together.
- [x] Measured parent counts across PostgreSQL's JIT threshold. Keep batching uncapped here because the threshold depends on the plan and available indexes.
- [x] Verify `$in` intersections, empty results and nullable lists against MikroORM.
