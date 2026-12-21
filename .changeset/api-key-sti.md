---
"@nest-boot/auth": minor
"@nest-boot/mastra-mcp": patch
---

Map credentials to `UserApiKeyEntity`, `WorkspaceApiKeyEntity` and `SystemApiKeyEntity` in one `api_key` table. Direct ORM consumers must create the enabled subtypes and query their mapped relations. GraphQL and the scoped services keep their existing names.

Use `instanceof` to identify the current API key and access its concrete relation. Remove the generic owner fields, `ApiKeyOwnerMap` and `OwnedApiKey`. Workspace OAuth grants are identified by `clientId`. MCP resolves system keys through `SystemApiKeyEntity`.
