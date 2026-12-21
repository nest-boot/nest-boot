---
"@nest-boot/auth": minor
"@nest-boot/file": minor
"@nest-boot/mastra-mcp": patch
---

Map credentials to `UserApiKey`, `WorkspaceApiKey` and `SystemApiKey` in one `api_key` table. Direct ORM consumers must create the enabled subtypes and query their mapped relations. The same classes serve as GraphQL output types and CASL subjects. Service results use `ApiKeyRecord<T>` and expose only credential metadata. Narrowing by subtype preserves the omission of hash and search fields.

Use `ApiKeyValidation` in place of `UserApiKeyValidation`, `WorkspaceApiKeyValidation` and `SystemApiKeyValidation`. Call `getWorkspaceApiKeyConnection(workspace, args, member?)` without passing GraphQL resolve info.

Use `ApiKey` as the root. `BaseApiKey` and `ApiKeyRepository` are no longer public exports. For custom ORM registration use `createApiKeySchema(options)` and the enabled subtypes in place of `createBaseApiKeySchema(options)` plus `ApiKey`.

`ApiKey`, `File` and API key service records expose a read-only `kind` discriminator. Use it in ORM queries and serialized records. GraphQL keeps `kind` hidden and exposes the concrete type through `__typename`.

The file package no longer exports `FileConnection` or `FileConnectionArgs`. Use `UserFileConnection` and `UserFileConnectionArgs` for personal files or `WorkspaceFileConnection` and `WorkspaceFileConnectionArgs` for workspace files. Use the `File` root entity for ORM queries across enabled subtypes.

File list services now accept MikroORM `FilterQuery<UserFile>` and `FilterQuery<WorkspaceFile>`. Replace imports of `ScopedFileWhere` with `FilterQuery` from `@mikro-orm/core`. Use fields mapped by the selected subtype. File reads, writes and draft creation use the corresponding subtype repository.

Use `kind` to narrow the current API key and access its concrete relation. Remove the generic owner fields, `ApiKeyOwnerMap` and `OwnedApiKey`. Workspace OAuth grants are identified by `clientId`. MCP identifies system keys by `kind === "system_account"`.
