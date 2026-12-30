# Workspaces, Three-Tier API Keys, Audit Actors & GraphQL Flows

## 1. Workspace Selection, Members & Invitations

- **Workspace selection**: Clients pass `X-Workspace: <workspaceIdOrSlug>` (or the `workspace` cookie; an empty `X-Workspace` header clears cookie selection).
- Top-level `workspaces` requires `admin.workspace:read`. Use `currentUser.workspaces` for the signed-in user’s active memberships, including administrators.
- `workspaceUpdate(id, input)` and `workspaceDelete(id)` return only `{ id }`. Use CASL `update` and `delete` for both scopes. Cross-workspace writes require `admin.workspace:update` or `admin.workspace:delete` and an RLS session scoped to the target.
- **Member profile separation**: `WorkspaceMember` (`type: WorkspaceMemberType.USER | SERVICE_ACCOUNT`) stores independent `name` and nullable `email` fields copied once on join. Always render `WorkspaceMember.name` / `email` in workspace member lists, assignees, and audit trails rather than querying `WorkspaceMember.user` (which requires self-access or global `admin.user:read`).
- **Invitations**: Managed via `workspaceInvitationCreate`, `workspaceInvitation(id)`, `workspaceInvitationAccept(id)` (returns `WorkspaceInvitationAcceptPayload { id, memberId, workspaceId }`), `workspaceInvitationReject(id)`, and `workspaceInvitationCancel(id)`. Note: `sendWorkspaceInvitationEmail` and internal Auth persistence reject active outer RLS transactions—call Auth services outside `em.transactional(...)`.

## 2. Three-Tier API Keys & Ceiling Semantics

API keys use single-table inheritance in `api_key`. Registering a scope enables its subtype (`UserApiKey`, `WorkspaceApiKey` or `SystemApiKey`) with a direct cascading foreign key. Query the mapped `user`, `member` or `systemAccount` relation. Query the concrete entity for one scope. For shared `ApiKey` queries, inspect `kind`. Narrow `ApiKeyRecord` by `kind` to access the matching relation. API key entities and service records expose a read-only `kind`. GraphQL clients can request `__typename` to identify the concrete type. Use the same three classes for GraphQL outputs and CASL subjects. Manage keys through the scope-specific services, which return copies without the hash.

Secrets are stored as SHA-256 hashes. Send `Authorization: Bearer <secret>`. Active cookie sessions take precedence over API keys on ordinary routes. With the OAuth provider enabled, Auth checks explicit OAuth credentials first. Resource challenge endpoints ignore session and workspace cookies.

| Key Type          | Owner & Prefix             | Permission Ceiling Rule                                                                                                                                                                                                                                                                                                                | Auto-Creation Convenience                                                                                                                                           |
| ----------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UserApiKey`      | `User` (`uak_`)            | Accepts user and workspace grants. Empty `permissions: []` inherits owner's full current permissions; non-empty intersects with owner's live grants.                                                                                                                                                                                   | Created for `currentUser` via `userApiKeyCreate`.                                                                                                                   |
| `WorkspaceApiKey` | `WorkspaceMember` (`wak_`) | Accepts workspace grants only; requires matching `X-Workspace`. Empty `permissions: []` inherits owning member's permissions; non-empty intersects with member's grants.                                                                                                                                                               | Omitting `memberId` in `workspaceApiKeyCreate` atomically creates a `SERVICE_ACCOUNT` member + key (`workspace-service-account:write` + `workspace-api-key:write`). |
| `SystemApiKey`    | `SystemAccount` (`sak_`)   | Platform-scoped (`DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS`: `admin.user:read\|update\|delete`, `admin.workspace:read`, `admin.workspace:update`, `admin.workspace:delete`, optionally narrowed by `features.apiKey.system.allowedPermissions`). Effective = `account ∩ key ∩ allowed`. **Empty `permissions: []` grants zero permissions.** | Managed only by admin User sessions (never API keys). Omitting `systemAccountId` in `systemApiKeyCreate` atomically creates an enabled `SystemAccount` + key.       |

### Terminal Revocation (`revokedAt`)

API keys have **no** deletion mutation and **no** `enabled` toggle:

- `userApiKeyRevoke(id)` / `workspaceApiKeyRevoke(id)` / `systemApiKeyRevoke(id)` idempotently sets `revokedAt`, `revokedBy`, `lastModifiedAt`, and `lastModifiedBy`.
- Successful authentication records `lastUsedAt` before the business transaction starts. A later business error preserves the timestamp.
- API key management reads, updates and revocations ignore MikroORM filters on key entities. Authorization checks, explicit predicates and applicable RLS policies determine access.
- Once revoked, authentication immediately rejects the key (without touching `lastUsedAt`) and any subsequent `*ApiKeyUpdate` call fails (`API key is revoked`). Rows are physically deleted only via `ON DELETE CASCADE` when the owning identity or workspace is deleted.

## 3. Exclusive Arc Audit Actors

- Built-in `UserApiKey`, `WorkspaceApiKey`, and `SystemApiKey` expose permission-checked `createdBy`, `lastModifiedBy`, and `revokedBy` relations (`User` for user/system keys; `WorkspaceMember` for workspace keys) backed by PostgreSQL `CHECK`-constrained Exclusive Arc FK columns (`ON DELETE SET NULL`).
- For workspace domain entities (such as `Issue` or `Project`), track `createdBy` and `lastModifiedBy` as nullable `@ManyToOne(() => WorkspaceMember, { ref: true, nullable: true, deleteRule: "set null" })` columns defaulting to `nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid`, resolving them in GraphQL only when the caller has access to view the workspace member.

## 4. Admin Impersonation

When `features: { admin: { enabled: true } }`, administrators with `admin.user:impersonate` (plus `admin.user:impersonate-admin` when targeting another admin) can call the `userImpersonationStart(id: ID!)` and `userImpersonationStop` GraphQL mutations (backed by `AdminUserService.impersonateUserSession` and `stopImpersonatingSession`). Both operations immediately refresh `RequestContext` identity, workspace membership, `AuthAbility`, and PostgreSQL RLS session variables within the same request, while `Session.impersonatedBy` preserves the acting administrator.
