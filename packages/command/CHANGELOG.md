# @nest-boot/command

## 8.6.0

### Minor Changes

- 1fbbe58: Use `ConfigService.isProduction` to choose the CLI entry. The CLI now reads the working directory’s optional `.env` before selecting an entry. Call `runCli()` without arguments. The `RunCliOptions` type and its `cwd` and `production` options have been removed. Set `NODE_ENV=production` to prefer `dist/cli.js`. To target another application, run `pnpm --dir path/to/app exec nb`.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- Updated dependencies [efdfd52]
- Updated dependencies [62f5fd1]
- Updated dependencies [341e185]
- Updated dependencies [6d5162f]
  - @nest-boot/config@8.4.0
  - @nest-boot/request-context@8.5.0

## 8.5.0

### Minor Changes

- c3e33d9: Pass an array of Nest modules to `CommandFactory.run()` to include CLI-only features alongside the application module.
  
  Register ordered MikroORM migration classes with `DatabaseModule.forFeature({ migrations })` in the CLI. Replace the old `migrationsList` option on root and feature registrations with this single entry point.
  
  `nb database migration create` now accepts only `--initial` and `--dump`. Remove `--name`, `--path` and `--blank` from existing scripts.
  
  When `nb database migration init` or `create` writes a TypeScript migration, it rebuilds a statically imported `migrations` array in filename order. Commit the generated `index.ts` alongside the migrations and rebuild the CLI.
- 1dbc24e: Run TypeScript CLI entries with Vite instead of ts-node. Install Vite ^8.3.8 as a development dependency and use top-level `await CommandFactory.run(AppModule)` in `src/cli.ts`. The CLI supports tsconfig paths and `import.meta.glob` without loading web plugins. Compiled `dist/cli.js` still runs directly in Node without Vite.

### Patch Changes

- 04b412d: Register entities through repository providers or feature modules. Default entity and migration directory scans are removed.
  
  Built-in Seeder support, the `nb database seeder` commands and both `fresh --seed` options are removed.
  
  The Vite plugin builds `src/cli.ts` without creating a separate database directory. Import the generated migration index in the CLI entry. The command runner no longer installs a process-wide MikroORM import hook.
- Updated dependencies [127266b]
  - @nest-boot/request-context@8.4.0

## 8.4.0

### Minor Changes

- 35740db: Import `NestFactory` directly from `@nestjs/core`. The `@nest-boot/common` wrapper and its one-bootstrap-per-process restriction have been removed. `CommandFactory` now uses Nest's native application context factory. Remove any explicit configuration of the deleted `nest-boot/common-no-direct-nest-factory` ESLint rule.
- 3edd3ee: **Breaking change in v8.** Upgrade `@nest-boot/command` and `@nest-boot/repl` together. Register `ReplCommand` in `AppModule.providers` and replace the standalone `repl(AppModule)` entry with `nb repl` or `node dist/cli.js repl`. The `repl` function has been removed.
  
  An interactive session shares the CLI's `command` request context until exit. Commands can use `this.context.app` and record a termination signal in `this.context.shutdown.signal`. The CLI owns application shutdown. Updated ESLint guidance and request context documentation reflect this lifecycle.

### Patch Changes

- Updated dependencies [93c4e7d]
- Updated dependencies [3edd3ee]
  - @nest-boot/request-context@8.3.0

## 8.3.0

### Minor Changes

- 97e13cc: `CommandFactory.run` now loads `CommandModule` automatically. Remove its import from the shared application module to keep the command registry out of HTTP startup.
- 5045088: Import `NestFactory` from `@nest-boot/common` for HTTP applications, standalone contexts and microservices. Only one bootstrap attempt is allowed per Node.js process, including CLI commands. Start another process after a failure or shutdown.
  
  Install `@nest-boot/repl` and move the `repl` import there from `@nest-boot/request-context`. Each session keeps its request context until exit and closes its Nest application on shutdown.

### Patch Changes

- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [b44809d]
- Updated dependencies [0d798eb]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [5045088]
  - @nest-boot/common@8.2.0
  - @nest-boot/request-context@8.2.0

## 8.2.0

### Minor Changes

- 3f52d8a: Add the `@/*` path alias (`${configDir}/src/*`) to `@nest-boot/tsconfig/app.json`, resolve configured TypeScript `paths` aliases during `nb` source execution in `@nest-boot/command`, and preserve reflected `@Field()` complexity defaults when merged with untyped `@ResolveField()` handlers in `@nestjs/graphql` 14.2+.

### Patch Changes

- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- 495015d: Merge `RequestContext.child()` into `RequestContext.run(callback, contextOrOptions?)` with tri-state `parent` semantics (`undefined` inherits the active context, `null` detaches into a root context, and a `RequestContext` instance sets a custom parent), replace `dependencyResolver` with `moduleRef?: ModuleRef` (preferring local `moduleRef` before falling back to parents), remove the unused `CreateRequestContext` decorator and `MethodArgs` type, roll back `registerMiddleware()` on circular dependencies, and migrate all internal callers, tests, and bilingual docs.
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [90b8a84]
- Updated dependencies [495015d]
- Updated dependencies [a246b76]
  - @nest-boot/request-context@8.1.0

## 8.1.0

### Minor Changes

- 783c5cd: Use space-separated paths for all built-in CLI commands. Run database commands
  as `nb database create`, `nb database migration create`,
  `nb database schema update`, or `nb database seeder run`, and start queue
  consumers with `nb queue start`. Update existing scripts to separate command
  words with spaces; colon-separated command paths are no longer registered.
  
  Entering a valid command prefix, such as `nb database` or
  `nb database migration`, now lists matching subcommands and exits successfully
  without executing any of them. Existing complete command paths retain priority.
