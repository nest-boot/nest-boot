---
"@nest-boot/eslint": patch
"@nest-boot/database": patch
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/file": patch
"@nest-boot/job-history": patch
---

Extend `database-repository-definition` to replace inherited `this.getEntityManager()` calls with `this.em` inside repositories and report external `repository.getEntityManager()` calls. Inject `EntityManager` directly in services that need it, including `JobHistoryService`.
