---
"@nest-boot/config": minor
---

The package's only direct peer dependency is `@nestjs/common`.

Import the static `ConfigModule` directly to inject `ConfigService`. In every environment the module loads an optional `.env` with Node's `process.loadEnvFile()`. Existing process values take precedence, and `${VAR}` references remain literal. Move any required settings from `.testing.env` into the test process environment or its working directory's `.env`.

Replace `forRoot` and `forRootAsync` calls with the module class. Replace direct construction of `ConfigService` with `ConfigService.instance`. Standalone code can call `ConfigService.get` and `ConfigService.getOrThrow` before bootstrapping Nest. The first access initializes the same singleton used for injection. Move namespaced factories and schema validation into application providers. The package now exports its own `ConfigService` with `get` and `getOrThrow` and drops the utilities re-exported from `@nestjs/config`.
