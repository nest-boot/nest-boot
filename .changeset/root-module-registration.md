---
"@nest-boot/auth": minor
"@nest-boot/config": minor
"@nest-boot/crypt": minor
"@nest-boot/custom-field": minor
"@nest-boot/database": minor
"@nest-boot/eslint": minor
"@nest-boot/file": minor
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/graphql-logger": minor
"@nest-boot/graphql-rate-limit": minor
"@nest-boot/hash": minor
"@nest-boot/health-check": minor
"@nest-boot/i18n": minor
"@nest-boot/jwt": minor
"@nest-boot/logger": minor
"@nest-boot/mailer": minor
"@nest-boot/mastra": minor
"@nest-boot/metrics": minor
"@nest-boot/queue": minor
"@nest-boot/queue-api": minor
"@nest-boot/redis": minor
"@nest-boot/schedule": minor
"@nest-boot/validator": minor
"@nest-boot/view": minor
---

Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks this convention. Automatic fixes are limited to unambiguous inline imports in the application root. Feature registrations require an explicit move.
