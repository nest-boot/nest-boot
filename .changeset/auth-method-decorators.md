---
"@nest-boot/auth": major
"@nest-boot/file": patch
"@nest-boot/mastra": major
---

Replace `@Can` and guard-based route permission checking with method-level `@PreAuthorize` / `@PostAuthorize` decorators:

- Add `@PreAuthorize` (shorthand and sync/async predicate overloads, plus class-level support for NestJS controllers/resolvers and Mastra discovery) with synchronous fast-path execution to preserve DataLoader batching, `async` Promise rejection semantics on denial, fail-closed `ForbiddenException` enforcement, full Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
- Add `@PostAuthorize` (entity shorthand with `null`/`undefined` passthrough and non-mutating subject classification, plus sync/async predicate overloads and RxJS `Observable` support).
- Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking while keeping `AuthGuard` synchronous and focused on authentication (401), `@Public()`, and `AuthAbility` initialization.
- Adopt `@PreAuthorize` / `@PostAuthorize` across `@nest-boot/auth` services (`UserService`, `WorkspaceService`, `WorkspaceMemberService`) and `@nest-boot/file` (`FileService`).
- Migrate `@nest-boot/mastra` default `MastraController` protection (`PreAuthorize("manage", Mastra)`) and agent discovery filtering (`PRE_AUTHORIZE_METADATA`) to `@PreAuthorize`.
