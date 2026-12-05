---
"node-jwe": minor
"@nest-boot/eslint": minor
"@nest-boot/crypt": minor
"@nest-boot/database-crypt": minor
---

Add the zero-dependency `node-jwe` package, expose the generic `@nest-boot/eslint/base` preset, add synchronous `CryptService` APIs, and upgrade `@nest-boot/database-crypt` to bidirectional transparent encryption:

- `node-jwe`: add RFC 7516 Compact JWE encryption and decryption (`CompactEncrypt`, `CompactEncrypt.prototype.encryptSync`, `compactDecrypt`, `compactDecryptSync`, `decodeProtectedHeader`, and `errors`) built exclusively on Node.js `node:crypto` and `node:zlib` with 1:1 `jose` compatibility.
- `@nest-boot/eslint`: export the framework-agnostic `@nest-boot/eslint/base` flat configuration preset (inherited by `@nest-boot/eslint/recommended`) without `nest-boot/*` domain or layout rules, and align `nest-boot/database-entity-property-config-from-types` with `@EncryptedProperty()` omitting storage type options.
- `@nest-boot/crypt`: switch `CryptService` from `jose` to `node-jwe`, remove `jose` from `peerDependencies`, and add synchronous `encryptSync()` / `decryptSync()` APIs backed by `node:crypto` `hkdfSync` and cached secret `KeyObject`s.
- `@nest-boot/database-crypt`: replace unidirectional `@BeforeCreate` / `@BeforeUpdate` hooks with a MikroORM custom `EncryptedType` so `@EncryptedProperty()` transparently encrypts on write, automatically decrypts when populated on read, keeps plaintext in JavaScript memory, fixes SQL columns to unbounded `TEXT` (disallowing custom `type`, `columnType`, `columnTypes`, and `length`), and caches verified `jwe -> plaintext` pairs for `compareValues()` to prevent phantom `UPDATE`s on `em.flush()`.
