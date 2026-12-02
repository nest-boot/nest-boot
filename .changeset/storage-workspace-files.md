---
"@nest-boot/storage": minor
"@nest-boot/database": minor
---

Move the temporary upload resolver into `StorageModule`. Migrate imports from `@nest-boot/storage-graphql` to `@nest-boot/storage`. `StorageModule` defaults to workspace-scoped `File` and `FileReference` entities and provides workspace file queries and mutations when Auth is registered. Register an owner with `StorageModule.forFeature([Owner])` to track its file references. GraphQL object types also receive a paginated `files` field.

File reference constraints, workspace policies, and usage checks follow the tables and columns discovered by MikroORM, including custom naming strategies.

Database feature factories can return an entity mapping with a MikroORM `discovery.afterDiscovered` hook when a feature needs the final SQL names.
