---
"@nest-boot/jwt": minor
---

Export `DEFAULT_JWKS_PATH` for the public `/.well-known/jwks.json` route. Add `JwtService.signPayload(payload, type)` for trusted protocol issuers that supply complete claims. It preserves the supplied issuer, audience, subject and timestamps while enforcing the signing key retention window.
