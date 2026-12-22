---
"@nest-boot/database": minor
"@nest-boot/history": minor
---

Expose inherited tenant scope metadata and add `createHistoryEntity` and `HistoryModule.forFeature` for transactional snapshots of MikroORM entities. Each snapshot has a UUIDv7 ID and preserves the source key type. Derive `changedFields` from the current MikroORM change set and capture full snapshots without reading prior history.
