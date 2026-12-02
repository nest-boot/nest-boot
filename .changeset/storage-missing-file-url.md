---
"@nest-boot/storage": minor
---

Expose a download URL that returns an empty HTTP 404 for missing files.

Manage files, owner references and retryable object cleanup without requiring an active workspace. Export the unscoped base classes as `BaseFile` and `BaseFileReference` and support overriding either through `StorageModuleOptions.entities`.
