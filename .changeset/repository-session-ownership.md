---
"@nest-boot/custom-field": minor
"@nest-boot/auth": patch
"@nest-boot/file": patch
---

Remove the manager parameter from `CustomFieldService.applyValueChanges`. Call `applyValueChanges(owner, action, changes)` inside the owner's `em.transactional(...)` callback. Field definition batches retain their originating database session. Invitation lookups and file publication use the database transaction to scope their work.
