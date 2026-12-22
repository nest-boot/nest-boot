# @nest-boot/history

## 8.1.0

### Minor Changes

- e82240c: Expose inherited tenant scope metadata and add `createHistoryEntity` and `HistoryModule.forFeature` for transactional snapshots of MikroORM entities. Each snapshot has a UUIDv7 ID and preserves the source key type. Derive `changedFields` from the current MikroORM change set and capture full snapshots without reading prior history.

### Patch Changes

- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.
- Updated dependencies [cb183d8]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
  - @nest-boot/database@8.12.0
