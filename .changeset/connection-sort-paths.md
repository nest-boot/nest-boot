---
"@nest-boot/graphql-connection": patch
---

Preserve cursor values when sorting through MikroORM references. Connections with no public sort fields now omit `orderBy` and retain descending ID pagination. TypeScript rejects `sortable: true` on filter callbacks. Use a string property path for sorting.
