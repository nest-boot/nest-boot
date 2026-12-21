# v8 Runtime, Config, CLI & Infrastructure Modules

## Nest Express application setup

Use native ESM (`"type": "module"`) and Node.js `>=24.21.0`. Install Nest and Express as runtime dependencies and Vite as a development dependency.

```bash
pnpm add @nestjs/common@^12.6.0 @nestjs/core@^12.6.0 @nestjs/platform-express@^12.6.0 express@5 reflect-metadata rxjs
pnpm add -D vite@^8.3.8 @nest-boot/vite typescript@6 eslint@10 @types/node@24 @types/express@5 \
  vitest@5 @nest-boot/tsconfig @nest-boot/eslint
```

In `vite.config.ts` use the standalone API configuration below. For a React frontend, see [full-stack layout](project-structure.md#vite-development-and-production-builds).

```ts
import { nestBoot } from "@nest-boot/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [nestBoot()],
});
```

Set `dev` to `vite`, `build` to `vite build && pnpm typecheck`, `typecheck` to `tsc --noEmit` and `start` to `node dist/server.js`. Include the Vite config in `tsconfig.json`.

```json
{
  "extends": "@nest-boot/tsconfig/app.json",
  "compilerOptions": {
    "tsBuildInfoFile": "./tsconfig.tsbuildinfo",
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src", "test", "vite.config.ts", "vitest.config.ts"]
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
- Use `isDebug` for diagnostics. It reads `getBoolean("DEBUG", false)`. Use `isProduction` for deployment decisions.
- Use `getNumber` for finite numbers and `getBoolean` for `true`, `false`, `1` or `0`. Both readers ignore surrounding whitespace. Boolean words are case-insensitive. Invalid or missing input uses the fallback or returns `undefined`. Use `getNumberOrThrow` or `getBooleanOrThrow` without a fallback for required settings. Validate domain limits in the owning provider.
- Decide optional module imports before Nest scans the application. When a flag comes from an injected provider, use it in the provider factory to configure behavior.

## Application startup

In `src/main.ts` export `async function createApp()`. Create the application with `NestFactory.create(AppModule, { abortOnError: false })` from `@nestjs/core`, configure [logging](../../nest-boot-logger/references/install.md), enable shutdown hooks and return the app. Leave `init()` and `listen()` to the plugin. Vite owns the development port. The built Node server reads `HOST` and `PORT`.

## CLI Commands (`@nest-boot/command`)

Use `pnpm exec nb` to run `src/cli.ts`. The runner uses the application’s Vite installation to resolve tsconfig paths without loading `vite.config.ts`. CLI-only development does not require the HTTP plugin. Use top-level `await` to keep dynamic imports available throughout command execution. `nb` reads `ConfigService.isProduction` before loading the application, including the working directory’s optional `.env` file. In production, `nb` prefers `dist/cli.js`, which runs directly in Node without Vite.

Share `AppModule` with `src/main.ts`. With `src/cli.ts` in place, `nestBoot()` builds `dist/cli.js` alongside the HTTP server.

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

For an interactive session, register `ReplModule` from `@nest-boot/repl` with `await CommandFactory.run([AppModule, ReplModule])` and run `pnpm exec nb repl`. The CLI owns one `command` request context for the session.

## Health Checks and Metrics

Import `HealthCheckModule.forRoot()` or `MetricsModule.forRoot()` to expose the corresponding HTTP endpoint. Bare imports expose services only. Pass `path` and `decorators` at registration time, including with `forRootAsync()`. Database, Redis, and Queue modules register their health indicators unless configured with `healthCheck: false`.
