---
"@nest-boot/eslint": minor
---

Report direct calls to MikroORM `setSessionContext()` and `clearSessionContext()` in the recommended ESLint configuration. Use `em.fork({ session })` to isolate work under a different database identity.
