---
"@nest-boot/auth": minor
---

Issue opaque OAuth access tokens with `oat_` and rotate refresh tokens with `ort_`. Clients must authorize again. OAuth no longer requires JwtModule. New API keys default to `uak_`, `wak_`, or `sak_`. Reissue custom API keys that start with the reserved OAuth prefixes before upgrading.
