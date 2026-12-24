---
"@nest-boot/eslint": patch
---

Fix `graphql-field-config-from-types` to infer GraphQL ID lists for string and number arrays named `ids` or ending in `Ids` or `IDs`. This prevents autofix from changing `postIds` from `[ID]` to `[String]`.
