---
"@nest-boot/file": minor
---

`File` exposes a read-only `kind` discriminator for ORM queries and serialized records. GraphQL clients can use `__typename` to identify the concrete file type.

The file package no longer exports `FileConnection` or `FileConnectionArgs`. Use `UserFileConnection` and `UserFileConnectionArgs` for personal files or `WorkspaceFileConnection` and `WorkspaceFileConnectionArgs` for workspace files. Use the `File` root entity for ORM queries across enabled subtypes.

File list services now accept MikroORM `FilterQuery<UserFile>` and `FilterQuery<WorkspaceFile>`. Replace imports of `ScopedFileWhere` with `FilterQuery` from `@mikro-orm/core`. Use fields mapped by the selected subtype. File reads, writes and draft creation use the corresponding subtype repository.
