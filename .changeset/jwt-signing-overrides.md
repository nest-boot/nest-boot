---
"@nest-boot/jwt": minor
---

Support `EdDSA`, `PS256` and `RS256` in addition to `Ed25519` (the default), `ES256` and `ES512`. `JwtService.sign()` now accepts `signingAlgorithm` and `signingKeyId`. Automatic key selection uses the newest active key for the selected algorithm. A pinned key must be active and match any explicit algorithm.

Use `preserveClaims: true` to sign complete claims from a trusted protocol issuer through the same method.
