# @nest-boot/command

Type-safe NestJS commands powered by Clipanion 4. Run `nb` from your application directory to execute its CLI entry script.

## Quick start

```bash
pnpm add @nest-boot/command @nest-boot/request-context
pnpm add -D vite@^8.3.8
```

```ts
import { BaseCommand, Command, Option } from "@nest-boot/command";

@Command({
  paths: [["greet"], ["hello", "user"]],
  usage: { description: "Greet a user." },
})
export class GreetCommand extends BaseCommand {
  name = Option.String({ required: true }); // string
  loud = Option.Boolean("--loud", false); // boolean
  prefix = Option.String("--prefix"); // string | undefined

  async execute(): Promise<void> {
    const name = this.loud ? this.name.toUpperCase() : this.name;
    this.context.stdout.write(`${this.prefix ?? "Hello"} ${name}!\n`);
  }
}
```

```ts
// src/app/app.module.ts
import { Module } from "@nestjs/common";

import { GreetCommand } from "../greet.command.js";

@Module({ providers: [GreetCommand] })
class GreetingModule {}

@Module({ imports: [GreetingModule] })
export class AppModule {}
```

```ts
// src/cli.ts
import { CommandFactory } from "@nest-boot/command";

import { AppModule } from "./app/app.module.js";

await CommandFactory.run(AppModule);
```

```bash
pnpm exec nb greet Alice --loud
pnpm exec nb --help
```

Use a separate path segment for each command word. For example,
`["database", "migration", "create"]` runs as `nb database migration create`.
Enter a group prefix, such as `nb database` or `nb database migration`, to list
matching subcommands without executing them. Add `--help` to a complete command
to see its options.

Register command classes in their domain module’s `providers` to use Nest dependency injection. `CommandFactory.run` imports `CommandModule` alongside your application module and discovers those commands at CLI startup. Commands and dependencies must be singletons. Parameter types are inferred by `Option` helpers. Commands implement `async execute()` and can return an exit code.

`nb` chooses the entry using `ConfigService.isProduction`. The process environment takes precedence over the working directory’s `.env` file. Development prefers `src/cli.ts`. Install Vite in the application even if you use a global `nb`. The CLI uses Vite’s `runnerImport` with tsconfig path resolution enabled. It supports aliases such as `@/*` and `import.meta.glob` without loading `vite.config.ts` or starting a dev server. Enable `experimentalDecorators` and `emitDecoratorMetadata` in your tsconfig for Nest dependency injection.

Production (`NODE_ENV=production`) prefers `dist/cli.js`. Node runs this entry directly without Vite. Both modes fall back to the other entry only if the preferred file is missing. Ensure your build resolves path aliases and use a Vite build for CLI code that calls `import.meta.glob`.

Use top-level `await CommandFactory.run(AppModule)` so the Vite runner stays active through asynchronous work and dynamic imports. The factory sets `process.exitCode` internally. Every command runs in an independent `RequestContext` of type `"command"`, including registered context middleware. `CommandModule` imports `RequestContextModule` automatically. The factory runs Nest lifecycle hooks and closes the application context after execution.

For CLI-only features, pass an array of module classes and dynamic modules, for example `await CommandFactory.run([AppModule, ReportModule])`. The factory imports them into one Nest application context.

Use `CommandFactory.run(AppModule, { args })` for programmatic command execution; it returns an exit code without exiting the process. `runCli()` takes no arguments and selects the entry in the current working directory using the same rules as `nb`. To target another project, run `pnpm --dir path/to/app exec nb` from the shell.

`RequestContext.get(token)` falls back to Nest singleton providers; unavailable or scoped providers return `undefined`.

`this.context.app` gives commands access to the running Nest application. The factory closes it after request middleware finishes. A long-running command handling termination can set `this.context.shutdown.signal` for Nest shutdown hooks. To enable `nb repl`, pass [`ReplModule`](../repl/README.md) alongside `AppModule` to `CommandFactory.run()` in `src/cli.ts`.

After publication, `npm install -g @nest-boot/command` provides a global `nb` executable. Run it from the application directory; the project still installs this package and its peers and provides its own CLI entry and module registration.

The repository example is runnable with `pnpm --filter @nest-boot/example-project-manager nb --help` after configuring its services and applying database migrations.

Unit tests live beside the source and run with `pnpm --filter @nest-boot/command test:unit`. CLI e2e tests live under `test/e2e/` and run with `pnpm --filter @nest-boot/command test:e2e` after building the package. `pnpm --filter @nest-boot/command test:cov` runs all projects with V8 subprocess coverage (`autoAttachSubprocess: true`) into `coverage`.

[Full documentation](https://github.com/nest-boot/nest-boot/blob/main/apps/docs/content/docs/command.mdx)
