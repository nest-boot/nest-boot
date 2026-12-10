# v8 Runtime, Config, CLI & Infrastructure Modules

## ESM, TypeScript 6 & ESLint v9 Setup

`package.json` must declare `"type": "module"` and Node.js `>=24.21.0`. Install compiler and test type peers alongside `@nest-boot/tsconfig`: `typescript@^6`, `@types/node@^24`, and `vitest@^5.1.1`.

`tsconfig.json` (application):

```json
{
  "extends": "@nest-boot/tsconfig/app.json"
}
```

`tsconfig.build.json` (application):

```json
{
  "extends": "@nest-boot/tsconfig/app.build.json"
}
```

`eslint.config.mjs` (application):

```js
import app from "@nest-boot/eslint/app";

export default [...app];
```

## Environment Configuration (`@nest-boot/config`)

`ConfigModule` loads `.testing.env` when `NODE_ENV === "testing"` and `.env` otherwise, with `expandVariables: true` and `cache: true`.

- Import `ConfigModule` directly in any feature module that injects `ConfigService`.
- Use `ConfigModule.forRoot({ validationSchema })` in `AppModule` when validating startup variables with Zod, or `ConfigModule.forFeature(registerAs("billing", () => ({ ... })))` for typed namespaced slices.
- Conditional module registration uses `ConditionalModule.registerWhen` from `@nest-boot/common`:

```ts
import { ConditionalModule } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { MetricsModule } from "@nest-boot/metrics";

ConditionalModule.registerWhen(() => MetricsModule.forRoot(), {
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    config.get("METRICS_ENABLED") === "true",
});
```

## Application startup

Import `NestFactory` from `@nest-boot/common` for HTTP apps, standalone contexts and microservices. Bootstrap once on the main thread. A failed startup or `app.close()` still consumes the process's single attempt. Run CLI and REPL entry points in separate Node.js processes. Import `repl` from `@nest-boot/repl` and call `repl(AppModule)`.

## CLI Commands (`@nest-boot/command`)

Create `src/cli.ts` sharing `AppModule` with `src/main.ts`:

```ts
import { CommandFactory } from "@nest-boot/command";

import { AppModule } from "./app/app.module.js";

await CommandFactory.run(AppModule);
```

`CommandFactory.run` imports `CommandModule` automatically in the CLI context. Omit it from the shared `AppModule` to keep the command registry out of the HTTP process.

Custom commands extend `BaseCommand`, live in `src/app/<domain>/commands/<stem>.command.ts`, and run inside an automatic `RequestContext` (`type: "command"`):

```ts
import { BaseCommand, Command, Option } from "@nest-boot/command";

import { SyncService } from "../services/sync.service.js";

@Command({
  paths: [["sync", "run"]],
  usage: { description: "Synchronize external catalog entries" },
})
export class SyncRunCommand extends BaseCommand {
  dryRun = Option.Boolean("--dry-run", false);

  constructor(private readonly syncService: SyncService) {
    super();
  }

  async execute(): Promise<void> {
    await this.syncService.run({ dryRun: this.dryRun });
  }
}
```

Invoke commands with space-separated subcommands via the `nb` binary:

```bash
pnpm exec nb --help
pnpm exec nb database migration up
pnpm exec nb database migration check
pnpm exec nb queue start --queue file --queue schedule
```

For compiled production deployments (`NODE_ENV=production`), `nb` (or `node dist/cli.js`) executes `dist/cli.js`.

## Health Checks, Metrics & JWKS Endpoints

Infrastructure modules that expose HTTP controllers use synchronous top-level options via `ConfigurableModuleBuilder.setExtras(...)` (powered by `configureController(BaseController, { path?, decorators? })` from `@nest-boot/common`):

- **`@nest-boot/health-check`**: `DatabaseModule` and `QueueModule` (including `ScheduleModule`) automatically register `"database"` and `"queue.<name>"` health indicators with `HealthCheckRegistry` unless `healthCheck: false` is set. Bare `HealthCheckModule` only provides `HealthCheckRegistry` and does **not** mount a controller. Call `HealthCheckModule.forRoot({ path?, decorators? })` (or `forRootAsync(...)`) in `AppModule` to mount `GET /health` (or `GET /api/health` when a global prefix `api` is configured, marked `@Public()` by default; omit `.forRoot()` to disable the route—the legacy `enabled` option is removed).
- **`@nest-boot/metrics`**: Call `MetricsModule.forRoot({ path?, decorators? })` (or `forRootAsync(...)`) in `AppModule` to mount `/metrics` (`path` and `decorators` are synchronous top-level options).
- **`@nest-boot/jwt`**: Call `JwtModule.forRoot({ jwks?: false | { path?, decorators? } })` (or `forRootAsync(...)`) in `AppModule` to mount `/.well-known/jwks.json` (pass `jwks: false` to omit `JwksController`; `jwks` is a synchronous top-level option).
