---
"node-jwe": minor
"@nest-boot/eslint": minor
"@nest-boot/crypt": patch
---

Add the zero-dependency `node-jwe` package, expose the generic `@nest-boot/eslint/base` preset, and switch `@nest-boot/crypt` to `node-jwe`:

- `node-jwe`: add RFC 7516 Compact JWE encryption and decryption (`CompactEncrypt`, `CompactEncrypt.prototype.encryptSync`, `compactDecrypt`, `compactDecryptSync`, `decodeProtectedHeader`, and `errors`) built exclusively on Node.js `node:crypto` and `node:zlib` with 1:1 `jose` compatibility.
- `@nest-boot/eslint`: export the framework-agnostic `@nest-boot/eslint/base` flat configuration preset (inherited by `@nest-boot/eslint/recommended`) without `nest-boot/*` domain or layout rules.
- `@nest-boot/crypt`: switch `CryptService` from `jose` to `node-jwe` and remove `jose` from `peerDependencies`.
