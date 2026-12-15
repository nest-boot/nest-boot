---
"@nest-boot/command": minor
"@nest-boot/repl": minor
"@nest-boot/eslint": patch
"@nest-boot/request-context": patch
---

**Breaking change in v8.** Upgrade `@nest-boot/command` and `@nest-boot/repl` together. Register `ReplCommand` in `AppModule.providers` and replace the standalone `repl(AppModule)` entry with `nb repl` or `node dist/cli.js repl`. The `repl` function has been removed.

An interactive session shares the CLI's `command` request context until exit. Commands can use `this.context.host.app` and record a termination signal in `this.context.host.shutdownSignal`. The CLI owns application shutdown. Updated ESLint guidance and request context documentation reflect this lifecycle.
