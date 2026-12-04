---
"@nest-boot/auth": major
"@nest-boot/custom-field": patch
"@nest-boot/file": patch
"@nest-boot/mastra": major
---

Replace `@Can` and guard-based route permission checking with method-level `@PreAuthorize` / `@PostAuthorize` decorators:

- Add method-only `@PreAuthorize` (shorthand and sync/async `({ ability, instance }, ...args)` predicate overloads) with synchronous fast-path execution to preserve DataLoader batching, Promise rejection semantics on denial for `async` and Promise-returning methods, fail-closed `ForbiddenException` enforcement, full own Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
- Add `@PostAuthorize` (single-action entity shorthand `@PostAuthorize(action)` with compile-time object return checking, runtime array/plain-object fail-closed rejection, and `null`/`undefined` passthrough, plus sync/async `({ ability, instance }, result, ...args)` predicate overloads and ordered RxJS `Observable` support).
- Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking and `AuthContext` coupling while keeping `AuthGuard` synchronous and focused solely on authentication (401) and `@Public()`.
- Always register `AuthMiddleware` (removing `middleware.register`), ensuring `AuthMiddleware` / internal `AuthContextManager` consistently initialize `AuthAbility` for both authenticated and anonymous HTTP requests.
- Split `AuthContext` into a pure read-only public provider (`user`, `session`, `apiKey`, `workspace`, `selectedWorkspace`, `member`, `ability`) and an internal unexported `AuthContextManager` owning request-context and RLS synchronization (`initialize`, `update`, `refresh`, `clear`, `clearWorkspace`, `clearMember`), removing `AuthContextPatch` from the public API.
- Adopt `@PreAuthorize` / `@PostAuthorize` across `@nest-boot/auth` services (`UserService`, `SessionService`, `WorkspaceService`, `WorkspaceMemberService`, `WorkspaceInvitationService`, `SystemAccountService`) and `@nest-boot/file` (`FileService`).
- Add `MastraAuthGuard` (default `UseGuards(MastraAuthGuard)` protection for `MastraController`) and `@MastraAuthorize` (class-level discovery authorization for Mastra tools, agents, and workflows) in `@nest-boot/mastra`.
