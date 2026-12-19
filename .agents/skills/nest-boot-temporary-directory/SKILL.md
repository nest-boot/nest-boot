---
name: nest-boot-temporary-directory
description: Create and automatically clean up request-scoped temporary directories with @nest-boot/temporary-directory in Nest Boot v8 HTTP, GraphQL, queue, scheduler, and CLI entrypoints. Use when importing TemporaryDirectoryModule, allocating isolated scratch paths with optional namespaces, capturing paths before Multer/Busboy or streaming callbacks run, handling custom RequestContext.run workers, or testing guaranteed cleanup on success and failure.
---

# Nest Boot temporary directories

## Choose the lifetime

Import `TemporaryDirectoryModule` where the service is used. Optionally configure `forRoot({ prefix })` to change the default `nest-boot-` prefix under `os.tmpdir()`. The first valid `create()` allocates a root shared by concurrent and nested work. Each call creates a unique subdirectory. Group files with a fixed namespace such as `"uploads"`. Keep user filenames out of directory selection.

HTTP, GraphQL, queue, schedule and CLI handlers already have a request context. For a standalone worker, await `RequestContext.run(work, { type: "worker", moduleRef: app.get(ModuleRef) })` so root middleware runs. Add `parent: null` to detach from an existing context.

## Finish before cleanup

Allocate the directory at the entry boundary and close over the path in Multer, Busboy or stream callbacks that can lose async context. Keep paths local to the request.

The root is removed on success or failure. Await pipelines, subprocesses and uploads before returning. Pass a durable storage key to detached work.

## References

- [Module Wiring, Streaming Integration & Cleanup Testing](references/usage.md)
