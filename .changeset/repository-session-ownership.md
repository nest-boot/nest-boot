---
"@nest-boot/custom-field": minor
"@nest-boot/auth": patch
"@nest-boot/file": patch
---

Move entity authorization to the owner service. When upgrading, remove the manager and action arguments and call `CustomFieldService.applyValueChanges(owner, changes)` after authorizing the new or locked entity inside its transaction. The field service enforces workspace scope, field roles and value validation. Concurrent custom field reads batch definition queries by workspace and owner type within the request. Invitation lookups and file publication use the database transaction to scope their work.

API key authentication now records `lastUsedAt` after validating the credential and its owner, before the business handler runs. Failed authentication leaves the timestamp unchanged. Remove any explicit registration of the former `ApiKeyUsageInterceptor` when upgrading.
