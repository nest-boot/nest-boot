# @nest-boot/repl

## 8.4.0

### Minor Changes

- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- Updated dependencies [1fbbe58]
- Updated dependencies [341e185]
  - @nest-boot/command@8.6.0

## 8.3.0

### Minor Changes

- 21f8c1e: Add `ReplModule` to enable `nb repl` through `CommandFactory.run([AppModule, ReplModule])` in `src/cli.ts`. When switching to the module, remove `ReplCommand` from `AppModule.providers` to avoid registering the command twice.

### Patch Changes

- Updated dependencies [04b412d]
- Updated dependencies [c3e33d9]
- Updated dependencies [1dbc24e]
  - @nest-boot/command@8.5.0

## 8.2.0

### Minor Changes

- 3edd3ee: **Breaking change in v8.** Upgrade `@nest-boot/command` and `@nest-boot/repl` together. Register `ReplCommand` in `AppModule.providers` and replace the standalone `repl(AppModule)` entry with `nb repl` or `node dist/cli.js repl`. The `repl` function has been removed.
  
  An interactive session shares the CLI's `command` request context until exit. Commands can use `this.context.app` and record a termination signal in `this.context.shutdown.signal`. The CLI owns application shutdown. Updated ESLint guidance and request context documentation reflect this lifecycle.

### Patch Changes

- Updated dependencies [35740db]
- Updated dependencies [3edd3ee]
  - @nest-boot/command@8.4.0

## 8.1.0

### Minor Changes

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
