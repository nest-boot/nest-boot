# @nest-boot/repl

Pass `ReplModule` alongside `AppModule` to `CommandFactory.run()` in `src/cli.ts` to enable `nb repl` only in the [CLI](../command/README.md). The CLI starts Nest once and keeps the same `command` request context active across evaluations.

```sh
pnpm add @nest-boot/repl @nest-boot/command @nest-boot/request-context @nest-boot/middleware
pnpm add -D vite@^8.3.8
```

```ts
// src/cli.ts
import { CommandFactory } from "@nest-boot/command";
import { ReplModule } from "@nest-boot/repl";

import { AppModule } from "./app/app.module.js";

await CommandFactory.run([AppModule, ReplModule]);
```

If you previously registered `ReplCommand` in `AppModule.providers`, remove it to avoid registering the command twice.

Run `pnpm exec nb repl` from the application directory. The CLI prefers `src/cli.ts` in development and `dist/cli.js` with `NODE_ENV=production`. A compiled deployment can run `node dist/cli.js repl` directly. Use `nb repl --help` to check registration without opening a session.

Use `get(MyService)` to look up a provider. Enter `.exit` to end the session. The CLI finishes request middleware before closing Nest. On POSIX systems, `SIGTERM` also closes the terminal and reaches Nest shutdown hooks. Ctrl+C can interrupt an evaluation. Background work already started may continue.

When migrating, remove the standalone `src/repl.ts` entry and its `repl` script. Add `"nb": "nb"` to `scripts` in `package.json` to run `pnpm nb repl`. Update middleware that checked for a `repl` context to use the CLI's `command` context.
