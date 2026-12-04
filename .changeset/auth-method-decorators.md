---
"@nest-boot/auth": major
"@nest-boot/mastra": major
---

Replace `@Can` and guard-based route permission checking with method-level `@PreAuthorize` / `@PostAuthorize` decorators and `runWithAbility`:

- Add `@PreAuthorize` (shorthand and sync/async predicate overloads, plus class-level support for NestJS controllers/resolvers and Mastra discovery) with synchronous fast-path execution to preserve DataLoader batching, fail-closed `ForbiddenException` enforcement, full Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
- Add `@PostAuthorize` (entity shorthand with `null`/`undefined` passthrough and non-mutating subject classification, plus sync/async predicate overloads and RxJS `Observable` support).
- Add `runWithAbility(ability, callback)` built directly on `@nest-boot/request-context` (`RequestContext.get(AuthAbility)`) for background queues, cron jobs, and tests.
- Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking while keeping `AuthGuard` focused on authentication (401), `@Public()`, and `AuthAbility` initialization.
- Migrate `@nest-boot/mastra` default `MastraController` protection (`PreAuthorize("manage", Mastra)`) and agent discovery filtering (`PRE_AUTHORIZE_METADATA`) to `@PreAuthorize`.
