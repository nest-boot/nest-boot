---
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/custom-view": minor
---

Generate `BulkArgs` for mutations that select records with the connection's `query` and `filter`. Registered resources also support `customViewId` on these mutations. Saved and supplied conditions intersect before execution, without pagination or sorting.

Keep original scalar inputs available across isolated resolver argument copies. Export `getConnectionFilterInput` and `getTimezoneOffset` so workers can reconstruct filters using their public inputs and the caller’s time zone.
