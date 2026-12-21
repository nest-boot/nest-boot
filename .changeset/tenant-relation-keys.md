---
"@nest-boot/database": patch
"@nest-boot/auth": patch
---

Fix inverse collection loading with scoped to-one relations. MikroORM now reads and writes each public reference by primary key, while a hidden mapping enforces the composite foreign key. This removes the runtime patch to the SQL driver's bulk insert method.

Check the generated migration for indexes and unique constraints. To retain the previous column order in a separate `@Index` or `@Unique`, explicitly include the tenant property after the scoped relation. The relation decorator's `index: true` continues to index both columns.
