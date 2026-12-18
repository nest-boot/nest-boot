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

Import the static `ConfigModule` directly in modules that inject `ConfigService`. Standalone scripts can call `ConfigService.get` and `ConfigService.getOrThrow` on the same singleton. The first access loads the working directory's optional `.env` using `process.loadEnvFile()` in every environment. Existing process variables take precedence. Values are strings and `${VAR}` is literal text.

- Read `isProduction`, `isDevelopment`, `isTesting` and `isDebug` on the injected service or on `ConfigService`. An empty or missing `NODE_ENV` counts as development. Use `NODE_ENV=testing` for tests. Only that exact value enables `isTesting`.
- Use `isDebug` for diagnostics. Only `DEBUG=true` and `DEBUG=false` override the default of `!isProduction`. Use `isProduction` for deployment decisions, since both flags can be true together.
- Use `getNumber` for finite numbers and `getBoolean` for `true`, `false`, `1` or `0`. Both readers ignore surrounding whitespace. Boolean words are case-insensitive. Invalid or missing input uses the fallback or returns `undefined`. Use `getNumberOrThrow` or `getBooleanOrThrow` without a fallback for required settings. Validate domain limits in the owning provider.
- Decide optional module imports before Nest scans the application. When a flag comes from an injected provider, use it in the provider factory to configure behavior.

## Application startup

Import `NestFactory` from `@nestjs/core` for HTTP apps, standalone contexts and microservices. For an interactive session, import `ReplModule` from `@nest-boot/repl` in `src/cli.ts`, call `await CommandFactory.run([AppModule, ReplModule])` and run `nb repl`. The CLI owns the application and one `command` request context for the session.

## CLI Commands (`@nest-boot/command`)

Install Vite in the application (`pnpm add -D vite@^8.3.8`) to run `src/cli.ts` with `nb`. The runner resolves tsconfig paths without loading the web Vite config. Use top-level `await` to keep dynamic imports available throughout command execution. `nb` reads `ConfigService.isProduction` before loading the application, including the working directory’s optional `.env` file. In production, `nb` prefers `dist/cli.js`, which runs directly in Node without Vite.

Share `AppModule` with `src/main.ts`:

```ts
import { CommandFactory } from "@nest-boot/command";

import { AppModule } from "./app/app.module.js";

await CommandFactory.run(AppModule);
```

For CLI-only imports, pass an array of module classes and dynamic modules. Register generated migrations with `CommandFactory.run([AppModule, DatabaseModule.forFeature({ migrations })])`. See [migration indexes](../../nest-boot-database/references/migrations.md).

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

## Health Checks and Metrics

Import `HealthCheckModule.forRoot()` or `MetricsModule.forRoot()` to expose the corresponding HTTP endpoint. Bare imports expose services only. Pass `path` and `decorators` at registration time, including with `forRootAsync()`. Database, Redis, and Queue modules register their health indicators unless configured with `healthCheck: false`.
