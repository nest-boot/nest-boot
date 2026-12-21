---
"@nest-boot/file": minor
---

Define file fields and resolvers on each GraphQL type that owns attachments. The `HasWorkspaceFileReferences` and `HasUserFileReferences` interfaces have been removed. Use `WorkspaceFileConnectionArgs` and `UserFileConnectionArgs` for both library and linked file queries. They replace `ReferencedWorkspaceFileConnectionArgs` and `ReferencedUserFileConnectionArgs`.

File connections support full-text search on filenames. For example, `query: "release used:false"` finds unused files named `Project Release notes.txt`. Generate a migration for the new `searchable_text` column and GIN index. Applications keeping existing file rows must populate the column for those filenames using `toSearchableText(file.filename)` from `@nest-boot/database`.

Select `used` in place of `isUsed`. To find unused files, replace the standalone `used` argument with `filter: { used: false }` or `query: "used:false"`. GraphQL batches usage checks and charges one point per selected file. The `FileUsage` virtual entity has been removed. Call `WorkspaceFileService.isWorkspaceFileUsed(file)` or `UserFileService.isUserFileUsed(file)` in application code. For direct MikroORM queries, populate the lazy `used` property.

Import `File` in place of the removed `FileObject` alias. Sign downloads through `signUserFileUrl` or `signWorkspaceFileUrl` on the scoped service. Direct calls to `FileService.signScopedFileUrl` require the expected file class as the second argument.

Temporary upload keys under `tmp/` require UUIDv7 filenames. Permanent files continue to support configurable primary keys.
