---
name: nest-boot-auth
description: Configure and use authentication, multi-workspace tenancy, three-tier API keys, CASL authorization, and PostgreSQL RLS mixins with @nest-boot/auth in Nest Boot v8. Use when setting up AuthModule.forRoot / forRootAsync, Better Auth OAuth/email flows, User/Admin impersonation, Workspace/WorkspaceMember/WorkspaceInvitation lifecycles, UserApiKey / WorkspaceApiKey / SystemApiKey + SystemAccount credentials, CASL buildAbility / @PreAuthorize / @GuardAuthorize / authorize / can, or mixinWorkspace / @WorkspaceManyToOne tenant boundaries.
---

# Nest Boot authentication and authorization

## Configure features

Declare roles, permissions, API key policies and OAuth scopes in the top-level `features` of `AuthModule.forRoot` or `forRootAsync`. Nest needs these before the factory runs to register entities and GraphQL enums. User identity is always available. Opt into workspace, admin and each API key scope with `{ enabled: true }`. Keep secrets, URLs, mail callbacks and `buildAbility` in the factory. Auth installs its middleware and global guard.

Auth owns the initial HTTP role and identity variables. Add [application variables](../nest-boot-row-level-security/references/policies-and-sessions.md) with `DatabaseSession.setVariables()` before `"database"`.

Set `primaryKey` in the root options or async factory to share one key strategy across all enabled Auth entities. Use canonical strings for UUID or bigint keys.

## Verify identity and access

- For user, invitation and personal key batch selections use `@Args()` with `UserBulkArgs`, `WorkspaceInvitationBulkArgs` or `UserApiKeyBulkArgs`. Preserve `query` and `filter` through the job and use the same scoped Auth services for counts, pages and per-record changes.
- For [authorized jobs](../nest-boot-queue/SKILL.md), put `@RunAsSubmitter()` from `@nest-boot/auth/queue` on the job. Auth owns the `auth-` string headers and restores the submitter on every attempt. User and administrator requests need no workspace. Preserve active membership, system account and credential IDs when present. Resolve permissions at execution time. Never copy HTTP headers or raw credentials into jobs. Keep business authorization in services.

- `@SelectedWorkspace()` reflects the requested ID or slug. The `x-workspace` header takes precedence over the cookie. Use `@AuthWorkspace()` for authorization after membership or system access has been verified.
- Display and search the member's workspace-specific `name` and `email`. The linked user profile is private to the user and callers with global `admin.user:read`.
- Give business resources their own grants in `workspacePermissions`. Map `:write` to read and write on the same resource. For example, gate cycle setup on `cycle:write` and keep workspace metadata edits separate.
- Build CASL rules synchronously from effective permissions after role expansion and key restrictions. In the service, use `@PreAuthorize` for a class check, then `authorize("update", issue)` on the loaded instance **before writing**. Use `authorizeUnrestricted` for operations requiring unconditional access across the type.
- Establish identity before opening a transaction. Apply [RLS policies and scoped foreign keys](../nest-boot-row-level-security/SKILL.md) for row isolation.

## Choose credentials

On ordinary routes, cookie sessions take precedence over API keys. Empty permissions inherit live owner grants for user and workspace keys, but grant zero access for system keys. Omitting `memberId` on a workspace key creates a service account. Return plaintext once. Revocation sets `revokedAt` permanently. Revoked keys are read-only and have no individual delete mutation.

For delegated OAuth access, enable workspace and `features.oauthProvider`, set `allowedPermissions` and bind consent to one active member. Use the same service authorization across REST, GraphQL and MCP. A grant carries only delegated workspace permissions and cannot replace a login session.

- Register each audience explicitly via `oauthProvider.resources` or `AuthModule.forFeature({ oauthProvider: { resources } })`. The empty default yields `invalid_target`. A controller path follows the Nest prefix and exclusions. `MastraMcpModule` already registers its path. Request one resource per grant, using the full public endpoint URL for MCP.
- Include OAuth tables in migrations. Reserve `oat_` and `ort_` for opaque access and refresh tokens. Keep `/.well-known/` discoverable outside the global prefix and proxy it when the frontend is separate.
- Preserve the signed query through login and consent. Select the workspace by ID on the authenticated consent request.

## References

- [Module Configuration, Roles, Permissions & CASL `buildAbility`](references/configuration-and-casl.md)
- [Workspaces, Three-Tier API Keys, Audit Actors & GraphQL Flows](references/workspaces-and-api-keys.md)
