---
"@nest-boot/graphql-rate-limit": patch
---

Reserve additional query cost before a field resolver runs when a schema transformer changes its arguments. Settle the actual cost using the effective arguments. This also applies to nested fields and merged root mutations.
