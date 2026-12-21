---
"@nest-boot/graphql-connection": patch
---

Add an inclusive cursor range bound alongside the strict tie-breaking predicate for non-null cursors on root-table scalar sort fields (`NOT NULL` columns in both directions, and nullable root columns when the effective SQL order places `NULL` values first) so PostgreSQL B-tree indexes can seek directly to the cursor boundary on deep pages. Validate cursor payloads against the sort field's scalar type and nullability metadata before querying the database.
