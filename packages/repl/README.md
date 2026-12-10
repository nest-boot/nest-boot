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

On POSIX systems, sending `SIGTERM` to an active session closes the terminal and waits for request middleware and Nest shutdown hooks before honoring default signal termination. Existing host signal handlers retain control. A standard input error also cleans up the session and sets a nonzero exit code.
