---
"@nest-boot/file": minor
---

Remove `primaryKey` configuration from `FileModuleOptions` and the unused `FileService.createDraft` helper. Managed `File`, `UserFile` and `WorkspaceFile` records always use UUIDv7 primary keys, permanent storage keys under `files/YYYY/MM/DD/` require lowercase UUIDv4 or UUIDv7 filenames without `id-` base64url encoding, and file resolvers and services validate UUID file IDs up front. Auth owners and domain attachment entities continue to support independent `primaryKey` configurations.

Before upgrading an installation that configured `FileModule` `primaryKey`, drain the `file` import queue, migrate `file.id` and referencing `file_id` columns back to `uuid`, and rename any `id-` permanent storage objects and saved download paths to their lowercase UUID keys.
