---
"@nest-boot/database": minor
"@nest-boot/auth": minor
"@nest-boot/file": patch
"@nest-boot/custom-field": patch
"@nest-boot/jwt": patch
"@nest-boot/job-history": patch
---

Use repositories for service persistence and remove the legacy ESLint suppressions. Support repository bindings for optionally mapped entities and explicit database sessions. Export the auth repositories used by application services. Applications that construct services manually must supply their repository dependencies. Nest-managed callers can continue injecting services as before.
