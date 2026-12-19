---
name: nest-boot-row-level-security
description: Design, migrate, audit, and verify PostgreSQL and PGlite native Row-Level Security (RLS) in Nest Boot v8 with @nest-boot/database, @nest-boot/auth, and MikroORM 7.2. Use when declaring @Entity({ policies }), composing mixinWorkspace / mixinUser / mixinWorkspaceMember / mixinTenant / mixinSoftDelete, configuring fail-closed DatabaseModuleOptions.session, handling app.auth.* session variables, scoping background queue/CLI forks with RequestContext.run, or testing tenant isolation under restricted database roles.
---

# Nest Boot v8 Native Row-Level Security (RLS)

Enforce defense-in-depth tenant and owner boundaries in PostgreSQL and PGlite using MikroORM 7.2 `@Entity({ policies })`, EntityManager session contexts, and `@nest-boot/auth` / `@nest-boot/database` UUIDv7 scope mixins.

## Core Rules

1. **Roles, privileges, and policies are separate layers.**
   - Run `pnpm exec nb database migration init` once to create `Migration00000000000000`, which provisions `anonymous` and `authenticated` `NOLOGIN NOINHERIT` roles, grants them to the connection role, and sets `ALTER DEFAULT PRIVILEGES` in `public`.
   - Declaring one or more entries in `@Entity({ policies: [...] })` automatically enables RLS on that table (or set `rowLevelSecurity: true | "force"` explicitly). Keep `metadataCache: { enabled: false }` (the `DatabaseModule` default) whenever `using` or `check` callbacks are functions.
   - Permissive policies combine with `OR`; restrictive policies (`type: "restrictive"`) combine with `AND` against the permissive set. Choose explicit `command` values (`"select"`, `"insert"`, `"update"`, `"delete"`, `"all"`) so read rules do not inadvertently allow writes.
   - Table owners, superusers, and `BYPASSRLS` roles bypass RLS unless forced or switched via `SET LOCAL ROLE`. Always verify RLS under `anonymous` / `authenticated` sessions, and continue enforcing action/field authorization in Services with CASL (`@PreAuthorize`, `authorize`).

2. **Use exact `@nest-boot/auth` session variables and mixins.**
   When `@nest-boot/auth` authenticates a request, `AuthMiddleware` switches the contextual `EntityManager` session to `role: "authenticated"` (or `"anonymous"`) and populates four UUID string variables (empty string `""` when unset):
   - `app.auth.user.id` — authenticated `User.id` (empty for `SystemAccount` or workspace `SERVICE_ACCOUNT` API keys).
   - `app.auth.workspace.id` — verified active `Workspace.id` (set only after membership or `SystemApiKey` workspace access is verified).
   - `app.auth.workspace_member.id` — active `WorkspaceMember.id` in the authorized workspace.
   - `app.selected.workspace.id` — unverified target workspace ID resolved from `x-workspace` header or `workspace` cookie.

   Prefer `@nest-boot/auth`'s built-in UUIDv7 mixins and composite FK decorators instead of hand-writing SQL strings:
   - `mixinWorkspace(BaseEntity)` + `@WorkspaceManyToOne(() => Target)` (uses `app.auth.workspace.id`)
   - `mixinUser(BaseEntity)` + `@UserManyToOne(() => Target)` (uses `app.auth.user.id`)
   - `mixinWorkspaceMember(BaseEntity)` + `@WorkspaceMemberManyToOne(() => Target)` (uses `app.auth.workspace_member.id`)
   - For custom non-Auth tenancy, use `mixinTenant(BaseEntity, ...)` + `@TenantManyToOne(() => Target)` from `@nest-boot/database` (default variable `app.tenant.id`).

3. **Fail-closed HTTP initialization via `DatabaseModuleOptions.session`.**
   Configure a synchronous `session` factory on `DatabaseModule.forRoot` / `forRootAsync` that initializes `RequestContext.current().type === "http"` forks to `role: "anonymous"` with empty `app.auth.*` variables before `AuthMiddleware` runs, while returning `undefined` for trusted `"command"` / `"queue"` root contexts unless you explicitly scope them.

4. **Cast empty session settings safely with `nullif(..., '')::uuid`.**
   `current_setting(key, true)` returns `NULL` or `''` when unset. Always wrap UUID casts in `nullif(current_setting('app.auth.workspace.id', true), '')::uuid` so empty variables evaluate cleanly to `NULL` instead of throwing invalid UUID cast errors.

5. **Establish session scope before opening transactions and never bypass EM session state.**
   - Finish pending reads and commit writes before changing identity. Auth switches the request manager when the RLS scope changes. Resolve entities again through injected repositories and keep explicitly forked managers within their original scope.
   - `em.setSessionContext(...)` and `em.clearSessionContext()` cannot run inside an active transaction (`em.isInTransaction()`). Call Auth services and choose the database scope before entering `em.transactional(...)`.
   - Use ORM repository methods or `em.execute(...)` (on `SqlEntityManager`) for raw SQL so MikroORM applies the EntityManager's session role and variables; `em.getConnection().execute(...)` bypasses EntityManager session state completely.
   - To scope a background job or local sub-task without mutating the parent `EntityManager`, fork the contextual EM with an explicit `session` and bind it inside `await RequestContext.run(async (ctx) => { ctx.set(EntityManager, scoped); ... })` (note: `RequestContext.run` creates a child context automatically when a context is active; there is no `RequestContext.child()` method).

## References

- [RLS Policies, Mixins, Child Contexts & Verification](references/policies-and-sessions.md) — Complete examples for `createSessionContext`, custom `@Entity({ policies })`, restrictive member/soft-delete policies, background job forks, and PostgreSQL E2E tests.
