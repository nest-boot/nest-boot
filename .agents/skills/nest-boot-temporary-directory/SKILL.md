---
name: nest-boot-temporary-directory
description: Create and automatically clean up request-scoped temporary directories with @nest-boot/temporary-directory in Nest Boot v8 HTTP, GraphQL, queue, scheduler, and CLI entrypoints. Use when importing TemporaryDirectoryModule, allocating isolated scratch paths with optional namespaces, capturing paths before Multer/Busboy or streaming callbacks run, handling custom RequestContext.run workers, or testing guaranteed cleanup on success and failure.
---

# Nest Boot v8 Request-Scoped Temporary Directories

Manage bounded-lifetime temporary directories with `@nest-boot/temporary-directory` (`^8.1.0`), backed by Node.js `>=24.21.0` `await using` (`mkdtempDisposable`) tied to `@nest-boot/request-context`.

## Core Principles

1. **Import `TemporaryDirectoryModule` in `AppModule` and in every consuming feature module.**
   Use a static import for the default `baseDir` of `"nest-boot"`. To choose another directory name under the system temporary directory, configure `TemporaryDirectoryModule.forRoot({ baseDir: "my-app" })` or `forRootAsync` once in the root module. Importing it in `AppModule` registers the `"temporary-directory"` `RequestContext` middleware, and importing `TemporaryDirectoryModule` in each consuming domain module exposes `TemporaryDirectoryService` to Nest DI without violating `@nest-boot/eslint` module boundaries. Never wrap it in a custom `@Global()` module.

2. **Allocate directories only inside an active, initialized `RequestContext`.**
   - HTTP/GraphQL requests, `@nest-boot/queue` processors, `@nest-boot/schedule` `@Cron`/`@Interval` handlers, and `@nest-boot/command` CLI commands already run inside an initialized root `RequestContext`.
   - Custom standalone workers must wrap their entire awaited unit of work in `await RequestContext.run(async () => { ... }, { type: "worker" })` (`parent: null` if detaching from an outer context so root middlewares execute).

3. **Resolve paths before entering third-party streaming or event callbacks.**
   Multer disk-storage callbacks, Busboy event handlers, or stream listeners can fire outside `AsyncLocalStorage` propagation. Call `const dir = await this.temporaryDirectoryService.create("uploads")` at the Controller, Interceptor, Processor, or Service entry boundary first, and let callbacks close over the plain `dir` string—never call `TemporaryDirectoryService.create()` inside an unpropagated event callback or store request paths on singleton class fields.

4. **Finish all file consumers before the `RequestContext` exits.**
   When the root `RequestContext` completes (whether normally or via an unhandled exception), the disposable root directory (`<os.tmpdir()>/<baseDir>/XXXXXX`) is recursively removed. Await every stream `pipeline()`, archive extraction, subprocess, or S3 upload (`uploadWorkspaceFile` / `uploadUserFile`) before returning; never hand a temporary path to a detached background promise, database row, or Redis queue payload.

5. **Validate `namespace` as a static identifier and keep cleanup ownership single.**
   Each `create(namespace?)` call creates a fresh unique subdirectory (`<root>/[<namespace>/]XXXXXX`). `namespace` is optional and restricted to `/^[A-Za-z0-9_-]{1,64}$/` (throws `TypeError` on slashes, dots, empty strings, or untrusted user filenames). Do not manually `rm -rf` directories owned by `TemporaryDirectoryService` unless reclaiming space mid-request after all handles close.

## References

- [Module Wiring, Streaming Integration & Cleanup Testing](references/usage.md) — Feature-module registration, bounded stream/Multer staging patterns, custom `RequestContext.run` workers, and E2E cleanup verification.
