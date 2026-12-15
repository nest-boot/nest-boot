---
"@nest-boot/jwt": minor
"@nest-boot/auth": patch
---

Use `JwtService.sign(payload, { type: "at+jwt" })` for complete claims from a trusted issuer. The OAuth provider now uses the same signing method as application tokens. Explicit `audience`, `subject` and `expiresIn` options override the corresponding payload claims.

**Behavior change.** Signing now honors `iss` and `iat` in the payload. Omit them to use the configured issuer and current time. Build payloads from trusted values. Verification still requires the configured issuer.
