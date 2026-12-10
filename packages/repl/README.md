# @nest-boot/repl

Open a Nest application in its own process with one request context for the interactive session.

When migrating, change the import of `repl` from `@nest-boot/request-context` to `@nest-boot/repl`.

```sh
pnpm add @nest-boot/repl @nest-boot/common @nest-boot/request-context
```

```ts
import { repl } from "@nest-boot/repl";

import { AppModule } from "./app/app.module.js";

await repl(AppModule);
```

After building, run `node dist/repl.js`. Use `get(MyService)` to look up a provider and `.exit` to end the session and close the application.

Ctrl+C can interrupt an evaluation. Any timers or background work it already started keep running until their owners stop them.

On POSIX systems, `SIGTERM` closes the active session and is passed to Nest shutdown hooks. After request middleware and Nest resources finish closing, Node exits when the event loop is empty. The host owns any other open handles and its process exit policy. A standard input error also cleans up the session and sets a nonzero exit code.
