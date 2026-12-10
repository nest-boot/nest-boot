---
name: nest-boot-logger
description: Configure and use structured Pino logging with @nest-boot/logger and @nest-boot/request-context in Nest Boot v8 applications. Use when bootstrapping LoggerModule, replacing the default NestJS logger, injecting transient INQUIRER-bound Logger instances, attaching request-scoped structured bindings via logger.assign(), logging Error stacks safely, or protecting credentials and sensitive headers from logs.
---

# Nest Boot v8 Structured Logging (`@nest-boot/logger`)

Record structured Pino logs correlated automatically with `@nest-boot/request-context` (`ctx.id`, `ctx.type`, HTTP `req`/`res`, `route`, and GraphQL `operation`).

## Core Rules

1. **Import `Logger` from `@nest-boot/logger` and `LoggerModule` in every consuming module.**
   - Do **not** import `Logger` from `@nestjs/common` in business classes and never instantiate `new Logger()` manually.
   - `LoggerModule` is a non-global singleton-core module: register `LoggerModule.forRoot()` (or `LoggerModule.forRoot(options)` / `forRootAsync(options)`) once in `AppModule`, and import static `LoggerModule` directly in each feature module whose providers inject `Logger` (never call `.forRoot()` / `.forRootAsync()` in feature modules, enforced by `app-structure/module-registration`; do not wrap it in a custom `@Global()` module).

2. **Bootstrap NestJS with `bufferLogs: true` and `app.resolve(Logger)`.**
   Because `Logger` is `@Injectable({ scope: Scope.TRANSIENT })` (using `@Inject(INQUIRER)` to bind the injecting class name automatically as `context`), resolve it via `app.useLogger(await app.resolve(Logger))` in `src/main.ts`.

3. **Rely on automatic `INQUIRER` context.**
   Inject `private readonly logger: Logger` in constructors without calling `setContext()`. Call `this.logger.setContext(...)` only in rare dynamic factories where Nest's `INQUIRER` cannot infer the concrete class name.

4. **Call `logger.assign(bindings)` only inside an active `RequestContext`.**
   `assign({ orderId, workspaceId })` attaches structured fields to the active `RequestContext`'s child Pino logger so all subsequent logs in that HTTP/GraphQL request, `@nest-boot/queue` job, `@nest-boot/schedule` tick, or `@nest-boot/command` CLI run include them automatically. For standalone callbacks outside an active `RequestContext`, wrap the unit of work in `await RequestContext.run(async () => { ... }, { type: "worker" })` or pass structured bindings as the second argument on the individual log call (`this.logger.log("Order processed", { orderId })`).

5. **Never log secrets, tokens, or raw untrusted payloads.**
   `@nest-boot/logger` redacts `req.headers.authorization` and `req.headers.cookie` by default. Never pass API keys, passwords, OAuth tokens, JWTs, encrypted secrets, raw webhook signatures, or full PII bodies into `assign()` or log objects; extend `LoggerModule.forRoot({ redact })` when custom headers or payload paths carry sensitive values.

## References

- [Bootstrap, Module Registration & Pino Options](references/install.md) — `main.ts` bootstrap, `LoggerModule.forRoot` options, default redaction, and non-HTTP `RequestContext.run` entrypoints.
- [Structured Logging, `assign()` & Error Serialization](references/usage.md) — Domain Service examples with `EntityRepository`, `assign()`, `Error` stack logging, and log-level guidelines.
