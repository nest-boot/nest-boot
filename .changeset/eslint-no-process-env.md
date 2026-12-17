---
"@nest-boot/eslint": minor
---

Disallow direct `process.env` reads and writes in production TypeScript source files under `@nest-boot/eslint/app` and `@nest-boot/eslint/library` via ESLint's `no-restricted-properties` rule, recommending `ConfigService` / resolved module options for reads and explicit options for writes while exempting test files (`*.spec.*`, `*.spec-d.*`, `test/**`).
