---
"@nest-boot/database": minor
"@nest-boot/file": patch
---

Export `getResourceOwnerType()` to read the entity class declared by `mixinTenant`. Personal and workspace files now declare their owners through the user and workspace mixins, preserving shared table access and orphan cleanup. Scoped file list criteria now accept the columns mapped by their file subtype, including in nested conditions. Define independent connections for `File`, `UserFile`, and `WorkspaceFile`.
