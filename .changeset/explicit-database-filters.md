---
"@nest-boot/database": patch
"@nest-boot/file": patch
"@nest-boot/custom-field": patch
---

Remove the default `activeFile` and `activeDefinition` filters. Direct file queries must specify the owner and `status: FileStatus.READY` for library results. Query active custom field definitions with `deletedAt: null`. Scoped services apply these conditions.

Disable MikroORM filters for built-in repository `load`, `loadBy` and their `OrFail` variants. Database row policies still apply. Use explicit `where` conditions for business restrictions.
