---
name: nest-boot-auth
description: Configure and use authentication, multi-workspace tenancy, three-tier API keys, CASL authorization, and PostgreSQL RLS mixins with @nest-boot/auth in Nest Boot v8. Use when setting up AuthModule.forRoot / forRootAsync, Better Auth OAuth/email flows, User/Admin impersonation, Workspace/WorkspaceMember/WorkspaceInvitation lifecycles, UserApiKey / WorkspaceApiKey / SystemApiKey + SystemAccount credentials, CASL buildAbility / @PreAuthorize / @GuardAuthorize / authorize / can, or mixinWorkspace / @WorkspaceManyToOne tenant boundaries.
---

# Nest Boot v8 Authentication, Workspaces, API Keys & CASL (`@nest-boot/auth`)

`@nest-boot/auth` (`^8.8.0`) installs Better Auth and integrates it with built-in MikroORM entities, GraphQL resolvers/connections, workspace multi-tenancy, three-tier API keys, CASL (`^7.0.0`) authorization, and PostgreSQL RLS session variables in a single `AuthModule`.

> **v8 consolidation note**: `@nest-boot/auth-graphql`, `AuthGraphQLModule`, `withAuthDatabaseConfig()`, `Base*` replacement entities, `assertCan`, and `getAbility` are removed in v8. `AuthModule` auto-registers its enabled concrete entities via `DatabaseModule.forFeature()` and its enums via `GraphQLModule.forFeature()`, installs `AuthGuard` as a global `APP_GUARD`, and wires `AuthMiddleware` automatically.

## Core Principles

1. **Opt-in feature flags at root, static `AuthModule` in feature modules.**
   Configure `AuthModule.forRoot(options)` or `AuthModule.forRootAsync(options)` once in `AppModule`, strongly typed over your `UserPermission`, `WorkspacePermission`, `UserRole`, and `WorkspaceRole` literal unions. Both methods use the top-level `features` object. Declare user and workspace roles, permissions, API key policies and OAuth scopes in `features` before Nest runs the factory. User identity is always on. Keep secrets, URLs, email callbacks and `buildAbility` in the factory. Enable capabilities explicitly:
   - `emailAndPassword` (enabled by default; `requireEmailVerification: true` by default) and flat `providers` (built-in social + OIDC/OAuth).
   - `features: { workspace: { enabled: true } }` — enables `Workspace`, `WorkspaceMember` (`USER | SERVICE_ACCOUNT`), `WorkspaceInvitation`, and `x-workspace` header / `workspace` cookie resolution.
   - `features: { admin: { enabled: true } }` — enables `AdminUserService`, admin user/session GraphQL operations, impersonation, and `SystemAccount` management APIs.
   - `features: { apiKey: { user: { enabled: true }, workspace: { enabled: true }, system: { enabled: true } } }`.
     Import static `AuthModule` in domain modules that inject auth services.

2. **Distinguish selected workspace from verified workspace scope.**
   - `@SelectedWorkspace()` (`SELECTED_WORKSPACE`) reflects the raw workspace target requested via `x-workspace` header (UUID or slug; takes precedence over `workspace` cookie).
   - `@AuthWorkspace()` (`Workspace` token / `app.auth.workspace.id`) is populated **only** after verifying active `WorkspaceMember` membership (or a `SystemApiKey` with valid platform workspace permissions). Always authorize domain operations against `@AuthWorkspace()`, never `@SelectedWorkspace()`.

3. **Respect `WorkspaceMember` profile privacy.**
   `WorkspaceMember` stores workspace-scoped `name` and nullable `email` initialized upon joining. Display and search `member.name` / `member.email` inside workspace UIs; `WorkspaceMember.user` is private and resolves only for self or callers granted global `user:read`.

4. **Enforce CASL permissions at the Service layer (`@PreAuthorize` + instance `authorize`).**
   - `buildAbility({ builder, permissions, userPermissions, workspacePermissions, user, workspace, member, selectedWorkspace })` runs synchronously from effective permissions **after** role expansion and API-key ceiling intersection.
   - Decorate Service methods (and entrypoints) with `@PreAuthorize("update", Issue)` for fast class-level checks, then call `authorize("update", issue)` after loading the concrete entity instance when rules carry field/condition constraints (or `getAuthAbility().authorizeUnrestricted("manage", Issue)` when unconditional type-wide authority is required).
   - Never use `@PostAuthorize` on mutating methods because `em.flush()` has already executed.

5. **Three-tier polymorphic API keys use a permanent `revokedAt` terminal lifecycle.**
   `UserApiKey` (`user_`), `WorkspaceApiKey` (`ws_`, auto-creating a `SERVICE_ACCOUNT` member when `memberId` is omitted), and `SystemApiKey` (`sys_`, backed by `SystemAccount` where empty `permissions: []` grants **zero** access) share one `api_key` table with stored generated FK cascades and Exclusive Arc audit columns (`createdBy`, `lastModifiedBy`, `revokedBy`). Plaintext secrets are returned **once** on creation (`Authorization: Bearer <key>`; cookie sessions take precedence over Bearer). Keys have no single-key delete mutation or re-enable toggle: `revoke*ApiKey` permanently transitions a key into a read-only `revokedAt` terminal state.

6. **Compose `@nest-boot/auth` RLS mixins on domain entities.**
   Use `mixinWorkspace(BaseEntity)` + `@WorkspaceManyToOne(() => Target)` (or `mixinUser` / `mixinWorkspaceMember`) so PostgreSQL RLS policies and composite same-tenant foreign keys align automatically with `app.auth.{user,workspace,workspace_member}.id`. Call Auth services **before** opening `em.transactional(...)`.

7. **Bind delegated OAuth credentials to one active member.**
   Enable `features.oauthProvider.enabled` with `features.workspace.enabled` and configure `features.oauthProvider.allowedPermissions`. The consent page defaults to `/oauth/consent` on `APP_URL` or the auth origin. The resource list defaults to `[]`. The issuer starts with an empty list and rejects authorization requests with `invalid_target` until a resource is registered. Set `oauthProvider.resources` explicitly or use `AuthModule.forFeature({ oauthProvider: { resources } })` to add public resource URLs, policies or controller paths. A controller path starting with `/` follows the Nest global prefix and exclusions. Give each resource its own path. Use the full MCP endpoint URL as its audience and request one resource per grant. When serving the frontend separately, proxy `/.well-known/` alongside the API. Preserve the signed OAuth query through login. The authenticated consent request selects a workspace by UUID. Auth middleware derives the workspace from the verified membership and populates `RequestContext` for REST, GraphQL and MCP. Apply the same `@PreAuthorize` and `authorize` checks across transports. OAuth grants carry only delegated workspace permissions and cannot substitute for a login session. Register the OAuth provider once. The internal `jwt()` plugin delegates signing to `@nest-boot/jwt` and reuses the `jwk` key store. Register `JwtModule.forRoot()` once in the root module and exclude `/.well-known/{*path}` from the global prefix for OAuth discovery and JWKS. Include `jwk` and the OAuth tables in migrations.

## References

- [Module Configuration, Roles, Permissions & CASL `buildAbility`](references/configuration-and-casl.md) — Complete `AuthModule.forRootAsync` setup, permission catalog rules, `@PreAuthorize` / `@GuardAuthorize` / `authorize`, and RLS entity mixins.
- [Workspaces, Three-Tier API Keys, Audit Actors & GraphQL Flows](references/workspaces-and-api-keys.md) — `WorkspaceMember` vs `User` privacy, invitations, `UserApiKey` / `WorkspaceApiKey` / `SystemApiKey` ceiling rules, Exclusive Arc audit columns, and impersonation.
