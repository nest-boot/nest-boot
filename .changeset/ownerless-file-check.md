---
"@nest-boot/file": patch
---

Fix repeated schema changes when no file reference owners are registered. Standalone files remain supported and the database still rejects all references. If an existing database uses `CHECK (false)` for `file_reference_owner_type_check`, explicitly drop that constraint before adding its replacement in the same migration.
