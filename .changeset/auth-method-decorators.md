---
"@nest-boot/auth": major
"@nest-boot/custom-field": patch
"@nest-boot/file": patch
"@nest-boot/mastra": major
---

Replace `@Can` and `AuthGuard` route permission checking with `@PreAuthorize` / `@PostAuthorize` / `@GuardAuthorize` decorators and automatic global `AuthGuard` registration:

- Add method-only `@PreAuthorize` (shorthand and sync/async `({ ability, instance }, ...args)` predicate overloads) with synchronous fast-path execution to preserve DataLoader batching, Promise rejection semantics on denial for `async` and Promise-returning methods, fail-closed `ForbiddenException` enforcement, full own Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
- Add `@PostAuthorize` (single-action entity shorthand `@PostAuthorize(action)` with compile-time object return checking, runtime array/plain-object fail-closed rejection, and `null`/`undefined` passthrough, plus sync/async `({ ability, instance }, result, ...args)` predicate overloads and ordered RxJS `Observable` support).
- Add self-contained NestJS Guard-level `@GuardAuthorize` decorator (shorthand `(action, subject, field?)` and sync/async `({ ability }, executionContext)` predicate overloads) attaching pre-built `CanActivate` guard instances to `GUARDS_METADATA` in top-to-bottom AND short-circuit order for class-level and route-level guard enforcement.
- Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking and `AuthContext` coupling; keep `AuthGuard` synchronous and focused solely on authentication (401) and `@Public()`, and automatically register `AuthGuard` globally as `APP_GUARD` in `AuthCoreModule`.
- Always register `AuthMiddleware` (removing `middleware.register`), ensuring `AuthMiddleware` / internal `AuthContextService` consistently initialize `AuthAbility` for both authenticated and anonymous HTTP requests.
- Remove `AuthContext` and `AuthContextPatch` from the public API (moving request-context and RLS synchronization to internal `AuthContextService`), store detached `ApiKey` entities (without the `key` hash) directly in `RequestContext`, and synchronize validated `Workspace` / `WorkspaceMember` / `AuthAbility` directly into `RequestContext` so application services read them via `RequestContext.get` / `RequestContext.getOrThrow`.
- Adopt `@PreAuthorize` / `@PostAuthorize` across `@nest-boot/auth` services (`UserService`, `SessionService`, `WorkspaceService`, `WorkspaceMemberService`, `WorkspaceInvitationService`, `SystemAccountService`) and `@nest-boot/file` (`FileService`).
- Protect dynamic `MastraController` by default with `@GuardAuthorize("manage", Mastra)` and add `@MastraAuthorize` (class-level discovery authorization for Mastra tools, agents, and workflows) in `@nest-boot/mastra`.
