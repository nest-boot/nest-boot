---
"@nest-boot/common": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/file": minor
"@nest-boot/auth": minor
---

Add `LowercaseIdentifier`, `SnakeCaseIdentifier`, and `KebabCaseIdentifier` compile-time identifier validation types to `@nest-boot/common`, reuse `KebabCaseIdentifier` for `RoleName` and `PermissionName` in `@nest-boot/auth` (also rejecting trailing hyphens), enforce lowercase `snake_case` `field` names and required `replacement` mappings for non-entity aliases in `@nest-boot/graphql-connection`'s `ConnectionBuilder.addField()`, and rename `@nest-boot/file`'s `UserFileFilter` and `WorkspaceFileFilter` fields from `mimeType` and `createdAt` to `mime_type` and `created_at`.
