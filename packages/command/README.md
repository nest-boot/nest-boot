# @nest-boot/command

Type-safe NestJS commands powered by Clipanion 4. Run `nb` from your application directory to execute its CLI entry script.

## Quick start

```bash
pnpm add @nest-boot/command @nest-boot/request-context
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

async function bootstrap() {
  await CommandFactory.run(AppModule);
}

void bootstrap();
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

Development prefers `src/cli.ts`; production (`NODE_ENV=production`) prefers `dist/cli.js`. The entry calls `CommandFactory.run(AppModule)`, which sets `process.exitCode` internally; it needs no exports. Call the factory once from the CLI bootstrap. Every command runs in an independent `RequestContext` of type `"command"`, including registered context middleware. `CommandModule` imports `RequestContextModule` automatically. Application initialization and shutdown hooks run normally; execution always closes the Nest application context. Source execution uses `ts-node` in transpile-only mode with its `experimentalResolver` and `preferTsExts` options enabled. ESM loading, relative extension remapping, decorator metadata and JSX follow the project tsconfig and `ts-node` settings. Source applications use `"type": "module"` and `module`/`moduleResolution` set to `"NodeNext"`. Configure `experimentalDecorators` and `emitDecoratorMetadata` for Nest dependency injection. Without a tsconfig, the CLI uses NodeNext and Nest decorator defaults.

Source execution resolves local `compilerOptions.paths` aliases (including `@/*` from `@nest-boot/tsconfig/app.json`) through TypeScript module resolution. Production `dist` builds must rewrite `paths` aliases at compile time (for example with `nest build`) or use Node.js subpath imports.

Use `CommandFactory.run(AppModule, { args })` for programmatic command execution; it returns an exit code without exiting the process. `runCli({ cwd, production })` executes the project entry script, which calls the factory to bootstrap the application and set its exit code.

`RequestContext.get(token)` falls back to Nest singleton providers; unavailable or scoped providers return `undefined`.

`this.context.app` gives commands access to the running Nest application. The factory closes it after request middleware finishes. A long-running command handling termination can set `this.context.shutdown.signal` for Nest shutdown hooks. Register [`ReplCommand`](../repl/README.md) as a provider to enable `nb repl`.

After publication, `npm install -g @nest-boot/command` provides a global `nb` executable. Run it from the application directory; the project still installs this package and its peers and provides its own CLI entry and module registration.

The repository example is runnable with `pnpm --filter @nest-boot/example-project-manager command --help` after configuring its services and applying database migrations.

Unit tests live beside the source and run with `pnpm --filter @nest-boot/command test:unit`. CLI e2e tests live under `test/e2e/` and run with `pnpm --filter @nest-boot/command test:e2e` after building the package. `pnpm --filter @nest-boot/command test:cov` runs all projects with V8 subprocess coverage (`autoAttachSubprocess: true`) into `coverage`.

[Full documentation](https://github.com/nest-boot/nest-boot/blob/main/apps/docs/content/docs/command.mdx)
