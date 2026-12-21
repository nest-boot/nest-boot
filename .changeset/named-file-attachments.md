---
"@nest-boot/file": minor
"@nest-boot/database": patch
"@nest-boot/eslint": patch
---

Replace the shared `FileReference` entity, `FileReferenceRepository` and `replaceFileReferences` with business attachment entities. Extend `mixinWorkspaceFile(BaseEntity)` or `mixinUserFile(BaseEntity)`, declare the scoped relationship and unique constraints, and register each table through `FileModule.forFeature`. Define attachment resolvers and synchronization in the domain. Detaching the last link keeps the file in the library.

For standalone MikroORM, use `createFileMapping` with its discovery callback. Query `FileUsage` for live counts.

`mixinPosition` preserves static properties of its base. The entity inheritance lint rule supports virtual entities declared with an expression.
