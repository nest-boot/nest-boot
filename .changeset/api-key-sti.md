---
"@nest-boot/auth": minor
---

Map credentials to `UserApiKeyEntity`, `WorkspaceApiKeyEntity` and `SystemApiKeyEntity` in one `api_key` table. Direct ORM consumers must create the enabled subtypes and query their mapped relations. GraphQL and the scoped services keep their existing names.
