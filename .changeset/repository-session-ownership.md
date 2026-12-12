---
"@nest-boot/custom-field": minor
"@nest-boot/auth": patch
"@nest-boot/file": patch
---

Call `applyValueChanges(owner, action, changes)` inside the owner's transaction. The overload accepting an explicit manager remains available. Field definition batches retain their originating database session. Invitation lookups and file publication use the database transaction to scope their work.
