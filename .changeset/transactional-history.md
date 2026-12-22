---
"@nest-boot/database": minor
"@nest-boot/history": minor
---

Expose inherited tenant scope metadata and add `createHistoryEntity` and `HistoryModule.forFeature` for transactional snapshots of MikroORM entities. Derive `changedFields` from the current MikroORM change set and capture full snapshots without reading prior history.
