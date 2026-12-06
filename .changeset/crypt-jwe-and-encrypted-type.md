---
"@nest-boot/eslint": minor
"@nest-boot/crypt": minor
"@nest-boot/database-crypt": minor
"@nest-boot/jwt": patch
---

Switch `@nest-boot/crypt` to `node-jwe`, expose the generic `@nest-boot/eslint/base` preset, and upgrade `@nest-boot/database-crypt` to stateless bidirectional transparent encryption:

- `@nest-boot/eslint`: export the framework-agnostic `@nest-boot/eslint/base` flat configuration preset (inherited by `@nest-boot/eslint/recommended`) without `nest-boot/*` domain or layout rules, recognize `EncryptedType` in `@Property()`, and align `nest-boot/database-entity-property-config-from-types` with `@EncryptedProperty()` omitting storage type options and requiring string-compatible property types.
- `@nest-boot/crypt`: switch `CryptService` from `jose` to `node-jwe`, remove `jose` from `peerDependencies`, remove the obsolete `isJwe` heuristic utility, namespace HKDF `info` under `"crypt"` / `"crypt:<context>"` with stateless on-demand key derivation for shared `APP_SECRET` domain separation, and add synchronous `encryptSync()` / `decryptSync()` APIs backed by `node:crypto` `hkdfSync`.
- `@nest-boot/database-crypt`: replace unidirectional `@BeforeCreate` / `@BeforeUpdate` hooks with a stateless MikroORM custom `EncryptedType` so `@EncryptedProperty()` transparently encrypts on write, automatically decrypts on read (matching `@Property()` loading and serialization defaults), keeps plaintext in JavaScript memory without caching plaintexts across operations, fixes SQL columns to unbounded `TEXT` (disallowing custom `type`, `columnType`, `columnTypes`, `length`, `defaultRaw`, and `concurrencyCheck`), lifts non-null defaults into `onCreate` (preserving explicit `null`s) so SQL DDL never emits plaintext `DEFAULT` clauses, and compares snapshots by decrypted plaintext in `compareValues()` to prevent phantom `UPDATE`s on `em.flush()`.
- `@nest-boot/jwt`: switch `Jwk.privateKey` to `@EncryptedProperty({ context: "jwt", lazy: true, hidden: true })` so verification queries avoid fetching encrypted private keys and signing key rotation encrypts and decrypts transparently via `CryptModule`.
