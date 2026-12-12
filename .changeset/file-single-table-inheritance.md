---
"@nest-boot/file": minor
---

Map UserFile and WorkspaceFile as MikroORM subtypes in the shared file table. Create files through the scoped services and query File for cross-scope maintenance. Existing database schemas need a kind discriminator column.
