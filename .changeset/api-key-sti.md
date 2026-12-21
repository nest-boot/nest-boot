---
"@nest-boot/auth": minor
---

Map credentials to `UserApiKeyEntity`, `WorkspaceApiKeyEntity` and `SystemApiKeyEntity` in one `api_key` table. Direct ORM consumers must create the enabled subtypes and query their mapped relations. GraphQL and the scoped services keep their existing names.

Migrate existing data before deploying. Preserve the discriminator values in `kind` and replace generated owner columns with direct `user_id`, `member_id` and `system_account_id` foreign keys. Update policies and constraints before removing the old owner ID.
