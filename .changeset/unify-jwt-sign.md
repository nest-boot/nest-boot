---
"@nest-boot/jwt": minor
"@nest-boot/auth": patch
---

Use `JwtService.sign(payload, { type: "at+jwt", preserveClaims: true })` for complete claims from a trusted protocol issuer. The OAuth provider uses this mode to preserve its issuer, audience, subject and timestamps while enforcing the signing key retention window. Application tokens keep their existing signing options.
