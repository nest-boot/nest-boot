---
"@nest-boot/repl": minor
---

Add `ReplModule` to enable `nb repl` through `CommandFactory.run([AppModule, ReplModule])` in `src/cli.ts`. When switching to the module, remove `ReplCommand` from `AppModule.providers` to avoid registering the command twice.
