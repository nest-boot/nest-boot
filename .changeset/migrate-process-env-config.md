---
"@nest-boot/auth": minor
"@nest-boot/config": patch
"@nest-boot/crypt": minor
"@nest-boot/database": minor
"@nest-boot/file": minor
"@nest-boot/graphql": minor
"@nest-boot/graphql-logger": patch
"@nest-boot/graphql-rate-limit": minor
"@nest-boot/hash": minor
"@nest-boot/health-check": patch
"@nest-boot/i18n": minor
"@nest-boot/jwt": minor
"@nest-boot/logger": minor
"@nest-boot/mailer": minor
"@nest-boot/mastra": minor
"@nest-boot/metrics": patch
"@nest-boot/queue": patch
"@nest-boot/queue-api": patch
"@nest-boot/redis": minor
"@nest-boot/schedule": patch
"@nest-boot/view": patch
---

Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
