---
"@nest-boot/graphql": patch
"@nest-boot/graphql-rate-limit": patch
---

Check list sizing against decorator return types with `ListSizeFor<T>` and validate the final schema at startup. An object with explicit `listSize` requires non-empty `sizedFields`. Direct lists omit it. The rate limiter rejects negative slicing arguments before execution and only uses object type costs to price list elements.
