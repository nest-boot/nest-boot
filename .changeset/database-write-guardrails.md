---
"@nest-boot/eslint": minor
---

Enable `database-no-raw-sql` and `database-prefer-unit-of-work` in the recommended TypeScript configuration. Prefer repository reads and managed writes so normal lifecycle subscribers can run. The checks cover MikroORM driver calls, exclude tests and allow read QueryBuilder execution.
