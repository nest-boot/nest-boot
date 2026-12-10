---
"@nest-boot/common": major
"@nest-boot/graphql": major
"@nest-boot/health-check": major
"@nest-boot/metrics": major
"@nest-boot/jwt": major
"@nest-boot/mastra": major
"@nest-boot/queue-api": major
"@nest-boot/auth": major
"@nest-boot/database": patch
"@nest-boot/queue": patch
"@nest-boot/redis": patch
---

Replace runtime dynamic controller/resolver monkey-patching and `enabled` feature toggles with NestJS-idiomatic synchronous `ConfigurableModuleBuilder.setExtras(...)` structural options and native class providers/controllers:

- **`@nest-boot/common`**: Remove `createDynamicController` and `withDynamicController` and rely on native import forwarding for controller decorators.
- **`@nest-boot/graphql`**: Remove `createDynamicResolver`, `withDynamicResolver`, and runtime `GraphQLSchemaFactory`/`NestContainer` hooks in favor of `configureResolver`.
- **`@nest-boot/health-check`, `@nest-boot/metrics`, `@nest-boot/jwt`, `@nest-boot/mastra`, `@nest-boot/queue-api`**: Move scan-time route/resolver configuration (`path`, `decorators`, `jwks`, `server`, `studio`) to synchronous top-level options on `forRoot` / `forRootAsync`, remove `enabled` flags, and mount HTTP controllers / GraphQL resolvers only via `forRoot` / `forRootAsync` so bare module imports stay lightweight for DI.
- **`@nest-boot/auth`**: Replace `admin: { enabled }`, `workspace: { enabled }`, and `apiKey: { enabled, user: { enabled }, workspace: { enabled }, system: { enabled } }` with synchronous top-level `features: { admin?, workspace?, apiKey? }` on `AuthModule.forRoot` / `forRootAsync`, registering only enabled entities, services, and native resolver classes (no `null`-returning factory providers).
- **`@nest-boot/database`, `@nest-boot/queue`, `@nest-boot/redis`**: Drop `HealthCheckRegistry.enabled` checks; indicators register whenever `HealthCheckModule` is active, and applications explicitly import `HealthCheckModule.forRoot()` to expose `/health`.
