---
"@nest-boot/common": minor
"@nest-boot/repl": minor
"@nest-boot/request-context": major
"@nest-boot/command": major
"@nest-boot/eslint": minor
---

Import `NestFactory` from `@nest-boot/common` for HTTP applications, standalone contexts and microservices. Only one bootstrap attempt is allowed per Node.js process, including CLI commands. Start another process after a failure or shutdown.

Install `@nest-boot/repl` and move the `repl` import there from `@nest-boot/request-context`. Each session keeps its request context until exit and closes its Nest application on shutdown.
