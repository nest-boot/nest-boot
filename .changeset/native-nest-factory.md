---
"@nest-boot/common": minor
"@nest-boot/command": minor
"@nest-boot/eslint": minor
---

Import `NestFactory` directly from `@nestjs/core`. The `@nest-boot/common` wrapper and its one-bootstrap-per-process restriction have been removed. `CommandFactory` now uses Nest's native application context factory. Remove any explicit configuration of the deleted `nest-boot/common-no-direct-nest-factory` ESLint rule.
