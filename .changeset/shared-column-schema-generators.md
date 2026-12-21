---
"@nest-boot/database": minor
"@nest-boot/auth": minor
---

Use session-backed SQL column defaults for tenant assignment in `mixinTenant`, `mixinWorkspace`, `mixinWorkspaceMember` and `mixinUser`. Omit the column or use SQL `DEFAULT` to assign the current tenant. The insert trigger no longer replaces explicit SQL `NULL` values. Normal column constraints and RLS policies apply.

`DatabaseModule` preserves single-column defaults and comments on shared composite foreign keys in PostgreSQL and PGlite. Standalone MikroORM schema generation can register `mixinSharedColumnSchemaGenerator(SqlSchemaGenerator)` or `mixinSharedColumnSchemaGenerator(PgliteSchemaGenerator)` in `extensions`. Regenerate migrations to install the column defaults and remove the tenant assignment triggers.
