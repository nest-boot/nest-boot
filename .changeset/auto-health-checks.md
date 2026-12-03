---
"@nest-boot/database": minor
"@nest-boot/health-check": minor
"@nest-boot/mailer": minor
"@nest-boot/queue": minor
"@nest-boot/redis": minor
---

Automatically mount `HealthCheckModule` from `DatabaseModule`, `RedisModule`, and `QueueModule` via `ConditionalModule` unless `healthCheck: false` is configured, add `enabled?: boolean` to `HealthCheckModuleOptions`, replace `@nestjs/terminus` with a built-in `HealthIndicatorService` and `HealthCheckService`, internalize `DatabaseHealthIndicator`, `RedisHealthIndicator`, and `QueueHealthIndicator`, and remove `MailerHealthIndicator` from `@nest-boot/mailer`.
