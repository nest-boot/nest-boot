# @nest-boot/repl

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
