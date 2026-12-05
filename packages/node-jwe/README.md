# node-jwe

Zero-dependency synchronous and asynchronous [RFC 7516](https://www.rfc-editor.org/rfc/rfc7516) Compact JSON Web Encryption (JWE) for Node.js, powered natively by `node:crypto` and `node:zlib` with 1:1 [`jose`](https://github.com/panva/jose) API compatibility.

## Features

- **1:1 `jose` Compact JWE compatibility**: `CompactEncrypt`, `compactDecrypt`, `decodeProtectedHeader`, and `errors`.
- **Synchronous APIs**: `CompactEncrypt.prototype.encryptSync` and `compactDecryptSync` for synchronous contexts such as ORM custom column types and serializers.
- **Zero runtime dependencies**: Built exclusively on Node.js `node:crypto` and `node:zlib`.
- **Full RFC 7518 JWE algorithm matrix**:
  - `alg`: `dir`, `A128KW`, `A192KW`, `A256KW`, `A128GCMKW`, `A192GCMKW`, `A256GCMKW`, `RSA-OAEP`, `RSA-OAEP-256`, `RSA-OAEP-384`, `RSA-OAEP-512`, `ECDH-ES`, `ECDH-ES+A128KW`, `ECDH-ES+A192KW`, `ECDH-ES+A256KW`, `PBES2-HS256+A128KW`, `PBES2-HS384+A192KW`, `PBES2-HS512+A256KW`
  - `enc`: `A128GCM`, `A192GCM`, `A256GCM`, `A128CBC-HS256`, `A192CBC-HS384`, `A256CBC-HS512`
  - `zip`: `DEF` (raw DEFLATE with decompression-bomb protection)

## Usage

```ts
import { randomBytes } from "node:crypto";
import { CompactEncrypt, compactDecryptSync } from "node-jwe";

const secret = randomBytes(32);
const jwe = new CompactEncrypt(new TextEncoder().encode("hello world"))
  .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
  .encryptSync(secret);

const { plaintext, protectedHeader } = compactDecryptSync(jwe, secret, {
  keyManagementAlgorithms: ["dir"],
  contentEncryptionAlgorithms: ["A256GCM"],
});
```
