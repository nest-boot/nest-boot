---
name: nest-boot-logger
description: Configure and use structured Pino logging with @nest-boot/logger and @nest-boot/request-context in Nest Boot v8 applications. Use when bootstrapping LoggerModule, replacing the default NestJS logger, injecting transient INQUIRER-bound Logger instances, attaching request-scoped structured bindings via logger.assign(), logging Error stacks safely, or protecting credentials and sensitive headers from logs.
---

# Nest Boot structured logging

## Bind log context

Register `LoggerModule.forRoot()` and import `LoggerModule` where needed. For Vite, set `bufferLogs: true` and call `app.useLogger(await app.resolve(Logger))` inside `createApp()` so every reload configures the new application. The transient logger derives `context` from the injecting class. Reserve `setContext` for factories where inference fails.

Pass one-off details as the second argument, e.g. `logger.error("Payment failed", { err, paymentId })`. Use `logger.assign({ workspaceId })` when subsequent logs in the current request, command or job need the same binding. In standalone workers initialize `RequestContext.run` with `moduleRef` or pass per-call bindings.

## Protect and filter output

Keep credentials and raw payloads out of logs. Custom `redact` replaces the default list. Preserve credential paths and consider sensitive database `params` even when debugging is off.

Pino defaults to `info`. `DEBUG=true` alone cannot reveal suppressed debug records. For [development filters](references/usage.md#filter-development-logs), run `jq` on raw output before `pino-pretty`. Use `--ignore` once to hide fields.

## References

- [Bootstrap, Module Registration & Pino Options](references/install.md)
- [Structured Logging, `assign()` & Error Serialization](references/usage.md)
