# @nest-boot/auth

Authentication, authorization, built-in MikroORM entities, GraphQL resolvers and
connections are provided by one `AuthModule`. The former `@nest-boot/auth-graphql`
package has been merged here; remove its dependency and `AuthGraphQLModule` import.

The example's handwritten `Initial` migration creates roles and default
privileges; generated migrations create and evolve tables and RLS policies.
Apply the complete migration sequence to a fresh database.

`@nest-boot/auth` installs Better Auth alongside its OAuth plugins. Declare
`better-auth` in the application only if you import it directly.

## HTTP paths

Better Auth uses the absolute path `/api/auth` by default. Both `forRoot()`
and `forRootAsync()` use the same path for sessions, provider callbacks and
email links. Nest's global prefix and exclusions do not change this path.
Set `basePath: "/v1/auth"` to expose that exact URL.

Use absolute paths for `middleware.includeRoutes` and `middleware.excludeRoutes`.
These filters apply to request identity resolution. A string matches a subtree,
and `{ path, method }` matches the specified method and exact path pattern.

Workspace OAuth starts with `oauthProvider.resources` set to `[]` by default.
Declare resource URLs in the root module or add them through
`AuthModule.forFeature()`. With no resources the issuer still serves discovery,
and authorization requests return `invalid_target`. The MCP module registers
its own endpoint automatically.

Use the public origin for `baseURL`, `AUTH_URL`, or its `APP_URL` fallback, such
as `https://example.com`. A full URL with a pathname is accepted only when that
pathname matches the effective auth path (for example,
`https://example.com/api/auth` with the default mount). Conflicting paths
are rejected during startup instead of silently overriding the middleware mount. If the selected framework URL is unset or empty, Better Auth's own environment
fallbacks, including `BETTER_AUTH_URL`, are resolved and checked against the same
mount before the backend is created.

To keep an existing mount, set its full public path in `basePath`, including
any prefix that was previously supplied by Nest. To adopt the new default, update client URLs, registered
provider callbacks and any full authentication URL that includes the old path.

## Source organization

Auth source lives in `common`, `core`, `workspace`, `admin`, and `api-key` feature directories. Each feature retains its own `entities`, `dtos`, `services`, `resolvers`, and supporting layers. Unit tests use the tested file's name and sit beside it; HTTP, database and application-bootstrap tests remain under `test`.

Core runtime coordination lives directly under `core`, including provider registration, request identity, enum registration, entity selection and Better Auth setup. Other feature providers live at their feature roots; API-key authentication belongs to `api-key/services`. `common` contains helpers shared across features. Internal imports point to the owning file. Application imports use `@nest-boot/auth`; the public barrel retains the exported API.

## Optional administration and credentials

Register `AuthModule.forRoot()` or `AuthModule.forRootAsync()` once in the application root, including when using the default GraphQL enums. Feature modules import the static `AuthModule` to inject services. Declare roles, permissions and OAuth scopes in `features` so Auth can register entities and enums before the runtime settings factory runs.

```typescript
AuthModule.forRoot({
  features: {
    user: {
      roles: { user: ["user-api-key:read", "user-api-key:write"] },
    },
    admin: { enabled: true },
    workspace: { enabled: true },
    apiKey: {
      user: { enabled: true },
      workspace: { enabled: true },
      system: { enabled: true },
    },
  },
});
```

User identity is always enabled. Each API-key owner has an independent switch. Workspace keys require workspace support. System keys can authenticate without administration, while system account and key management require `features.admin.enabled`. Grant permissions separately through roles or direct assignments.

System-only applications register SystemAccount and ApiKey for authentication without exposing system-account GraphQL types or management endpoints. Provision credentials through a trusted application command and use them on application-owned APIs; built-in user/system management APIs stay disabled until administration is enabled.

Disabled features register no corresponding services, GraphQL operations or persistence tables. Basic registration, sign-in, user self-service and sessions remain available. AuthModule registers the enabled entity classes and API-key schema; direct ORM consumers select the required models explicitly.

## Optional workspaces

Workspace features are disabled by default. Enable them with
`AuthModule.forRoot({ features: { workspace: { enabled: true } } })`, or pass the same `features` object alongside `useFactory` in `forRootAsync()`.

Each Nest application builds its own schema and permission catalogs at startup.

AuthModule automatically registers its enabled entities through `DatabaseModule`.
Use `nb database migration` and `nb database schema`
from your application's CLI entry to share runtime configuration and entity metadata.
No separate MikroORM config file or auth configuration helper is needed.
For direct ORM consumers, `entities` and `workspaceEntities` contain the complete model. To register selected scopes, include `ApiKey`, `createBaseApiKeySchema({ user, workspace, system })`, the corresponding concrete key classes and their identity targets. The abstract schema supplies feature-dependent audit relations, constraints and RLS. Ordinary fields, indexes and `SearchableProperty` are defined on `ApiKey`. Auth entities share the application database schema; Auth has no separate schema configuration.

Disabled applications expose no workspace/member/invitation/member-key GraphQL APIs
or user workspace/invitation relation fields. Their middleware ignores workspace
selectors and grants no workspace permissions. Independently enabled user or system-account keys remain available.
`features.apiKey.workspace` configuration requires workspace features. Workspace services resolve
to `null` when disabled and should only be injected by applications enabling the feature.

Existing applications must set `features.workspace.enabled` before generating migrations
to retain workspace tables. `User.members` was removed to prevent automatic discovery
of optional entities; use `WorkspaceMemberService` for membership queries.

## WorkspaceMember and WorkspaceInvitation rename

Use `WorkspaceMember`,
`WorkspaceInvitation`, `WorkspaceMemberService`, `WorkspaceInvitationService`, and `AuthWorkspaceMember`.
Workspace ownership remains the
`workspace` relation, and workspace-role configuration still lives under
`workspace`.

WorkspaceMember permissions use `workspace-member:*`, including `workspace-member:invite` for invitation management,
including custom ability builders, stored grants, and application policies.
The example database tables, foreign keys, indexes, policies, and grants use
`workspace_member` / `workspace_invitation`. The regenerated
`Initial → generated schema migrations` and snapshot target a fresh database only;
they are not an in-place migration for existing installations.

`WorkspaceInvitationService.getWorkspaceInvitationByUser(id, user)` and
`getWorkspaceInvitationByWorkspace(id, workspace)` retain explicit parent-scoped lookups.
Connection queries use `WorkspaceMemberConnection` / `WorkspaceInvitationConnection`.
Service checks, request RLS, transaction boundaries, and special execution
contexts are preserved.

## Built-in entities

Auth owns the concrete `User`, `Account`, `Session`, `Verification`,
`Workspace`, `WorkspaceMember`, `WorkspaceInvitation`, `SystemAccount` and `ApiKey` entities, their GraphQL
metadata, relations, RLS policies, and connections. There are no public auth
`Base*` classes or `AuthModuleOptions.entities` overrides.

`ApiKey` is the abstract root of the `api_key` table. MikroORM registers
a concrete subtype for each enabled key scope.
`UserApiKey`, `WorkspaceApiKey`, and `SystemApiKey` are ordinary GraphQL DTOs,
each with its own permission enum and concrete identity field. They do not
inherit ORM state or expose stored credential hashes.

`AuthModule` registers the core entities through `DatabaseModule` automatically and
includes workspace models when `features.workspace.enabled` is true. Use the application's
`nb database` commands for schema and migration operations. No separate
`mikro-orm.config.ts` is needed. Direct MikroORM consumers register the required entity classes and native API-key schema explicitly. All Auth models share the application database schema; Auth does not read database environment configuration or configure SQL search paths.

Use separate related business entities and additional field resolvers to extend
these models. Import the built-in classes directly for relation targets; do not
redeclare or register replacement auth entities. Role/permission catalogs, ability
builders, delivery callbacks, and provider settings remain configurable.

`Account.user` and `Session.user` are `Ref<User>` relations. Read the owner's ID
through `record.user.id`. The database column remains `user_id` with cascading
deletion. Better Auth continues to use `userId`; the adapter translates it.

## Service method naming

Service methods use explicit domain names without deprecated aliases:

- `AdminUserService.setUserRoles` replaces roles, while `setUserPermissions` replaces
  direct grants. `UserService.getEffectiveUserPermissions` and
  `WorkspaceMemberService.getEffectiveWorkspaceMemberPermissions` include role-derived grants.
- `UserApiKeyService`, `WorkspaceApiKeyService` and `SystemApiKeyService` use
  scope-specific `create*ApiKey`, `update*ApiKey`, `revoke*ApiKey`, `delete*ApiKey`
  and lookup names.
- `WorkspaceMemberService.getWorkspaceMemberByUser(workspace, user)` finds only active
  memberships; `getWorkspaceMember(id)` reads a member in the request's selected workspace.
  It replaces `getWorkspaceMemberById(workspace, memberId)` without an alias. The Service
  requires a selected workspace, checks its read ability, and queries by both
  member ID and workspace using the RLS-scoped manager.
- `SessionService.setSessionCookie` writes response cookies without changing the
  current request's identity, abilities, or RLS scope.
- `AuthService.updateCurrentUser` and `deleteCurrentUser` are self-service flows;
  `AdminUserService.updateUser` and `deleteUser` target a specified user when administration is enabled.
  `AuthService.getAccountInfo` reads provider account information server-side.
- Session-bound Auth and Session service operations require the verified request
  session and reject API keys. Upstream calls use its signed session cookie;
  Better Auth validates native cache ownership and expires outdated cookie chunks.
  Explicit OAuth account-cookie selection retains upstream owner validation.
- Registration and sign-in validate and adopt an issued session before publishing
  cookies. GraphQL payload/entity methods reuse that identity; tokenless registration
  and OAuth redirects do not authenticate the request.

`update*` methods patch fields, `set*` methods replace a value or collection, and
domain operations such as `removeWorkspaceMember`, `revokeSession`, and `cancelWorkspaceInvitation`
keep their distinct meanings. These service API renames do not rename GraphQL
fields or the underlying Better Auth APIs.

## Connection query services

Connection-returning methods use `get<Entity>Connection` for an unscoped entity connection
and `get<Entity>ConnectionBy<Parent>` when a parent supplies the query scope.
For example, `getApiKeyConnectionByUser(user, args)` and
`getApiKeyConnectionByWorkspace(workspace, args)` take the parent first and
pagination arguments second. Collection queries use connections rather than separate
array or offset-based APIs. GraphQL field names, arguments, authorization, and
pagination behavior are unchanged.

Use `WorkspaceService.getWorkspaceConnectionByUser(user, args)` and
`WorkspaceMemberService.getWorkspaceMemberConnectionByWorkspace(workspace, args)` for workspace/member connections, and
`UserApiKeyService.getUserApiKeyConnection(user, args)` / `WorkspaceApiKeyService.getWorkspaceApiKeyConnection(workspace, args)`
for API-key connections. Services own authorization, query scopes and
`ConnectionManager` execution. User, session, workspace, member, API-key and
invitation connection reads retain the request's native RLS scope. API-key ownership and credential permission ceilings still apply.

Use the member and invitation connection services to query workspace children;
each service authorizes its own scope. API-key persistence callbacks are private;
transports call the service's connection methods directly.

## WorkspaceInvitation pagination

`WorkspaceMemberService.getWorkspaceMemberUser(member)`,
`WorkspaceInvitationService.getWorkspaceInvitationInviter(invitation)` and
`getWorkspaceInvitationWorkspace(invitation)` implement the corresponding GraphQL relation
fields. Users may read their own member-user association before selecting
a workspace. Other member-user access, including API keys, requires the selected
workspace and global user-scoped `user:read`. WorkspaceInvitation parent access allows either
the recipient's user session or the selected workspace with `workspace-member:invite`.
Reading another inviter's User additionally requires global user-read permission. They re-read parents and targets with injected
`this.em` and request RLS, never using a privileged reference's cached entity.

`WorkspaceInvitationService.getWorkspaceInvitation(id)` is the RLS-backed single-invitation lookup.
It allows the recipient's session or the selected workspace's `workspace-member:invite`
permission, then checks recipient ownership or workspace ownership and instance-level ability.
WorkspaceMember API keys can use the workspace path without a user identity; failing
recipient authorization does not prevent independently authorized workspace access.
It uses the request manager without clearing its native session or disabling filters.
Applications must define recipient SELECT policies
in addition to their workspace policy if invitees may read before membership.
Recipient-specific lookup helpers and pagination retain their explicit authorization
while reading through the request manager. Acceptance and rejection use authorized
cross-identity contexts supplied by infrastructure; creation and cancellation retain request RLS.

`WorkspaceInvitationService.getWorkspaceInvitationConnectionByWorkspace(workspace, args)` and
`getWorkspaceInvitationConnectionByUser(user, args)` return Relay connections rather than arrays.
Pass connection arguments such as `{ first: 20, after: cursor }` and read
`edges` and `pageInfo` from the result.

The service calls `ConnectionManager` after authorization, using the request
ORM manager without disabling filters or native RLS. It enforces the selected workspace or
current recipient regardless of caller filters; recipient lists include only
unexpired pending invitations. Deleting a workspace cascades to its invitations.

`@nest-boot/graphql-connection` and `@mikro-orm/sql` are now peer dependencies.
`AuthModule` registers the built-in `WorkspaceInvitationConnection`; no application-owned
connection definition is required. Its GraphQL transport exposes these connections as
`Workspace.invitations` and `User.invitations` field resolvers.

## Authorization TODO

### Release blockers

- [x] Restrict the permissions supplied to configured user and workspace
      Ability builders: User Keys use the intersection with their principal's
      effective permissions; WorkspaceMember Keys likewise intersect with their member's current grants. Empty key permissions inherit the owner's full grants.
- [x] Add one shared permission normalizer and validator for configured user and
      workspace permission catalogs. Reject empty, duplicate, and unknown
      permission values at service boundaries.
- [x] Apply permission-catalog validation when creating users and workspace
      members and when calling `setUserPermissions()` or
      `setWorkspaceMemberPermissions()`.
- [x] Validate API-key permissions by owner type: WorkspaceMember Keys may contain
      workspace permissions only; User Keys may contain configured user and
      workspace permissions.
- [x] Prevent API-key privilege escalation on creation and update. User-scoped
      permissions must not exceed the owning user's effective permissions;
      WorkspaceMember Key permissions must not exceed both the owning member's and the issuer's
      effective workspace permissions. User Key access to a workspace must continue to be
      intersected with the user's current membership permissions at request
      time.
- [x] Add module-level API-key defaults and grant limits, and prevent an
      authenticating API key from delegating permissions it does not have.
- [x] Enforce user and workspace abilities inside authorization-sensitive
      `UserService`, `AdminUserService`, `WorkspaceService`, `WorkspaceMemberService`,
      `WorkspaceInvitationService`, and `UserApiKeyService` and `WorkspaceApiKeyService` operations, so
      direct service injection cannot bypass Resolver or Controller metadata.
      Authentication middleware primitives remain internal identity-resolution
      paths rather than privileged business operations.
- [x] Make lifecycle roles explicit with `features.user.defaultRole`,
      `features.user.adminRoles`, `features.workspace.defaultRole`, and
      `features.workspace.creatorRole`. Validate every configured lifecycle role at
      startup and use it throughout User, Workspace, API Key, guard, and adapter
      paths.
- [x] Add the remaining regression tests for over-privileged API-key creation
      and updates. Unknown direct permissions, API-key reads, service-level
      authorization, and invalid lifecycle role configuration are covered.

### Follow-ups

- [x] Support multiple requirements from the same authorization scope on one
      handler. Repeated `@PreAuthorize` declarations always use
      `all` matching semantics.
- [x] Document permission catalogs, direct-permission validation, creator-role
      invariants, API-key permission ceilings, and multi-requirement behavior
      after the contracts above are finalized.

## User and session connections

`Query.usersCount`, `Query.workspacesCount`, and `Workspace.membersCount` accept the same search and filter arguments as their lists. Each count follows its list's authorization and returns `count` and `precision`.

`UserService.getUserConnection(args)`, `SessionService.getSessionConnectionByUser(user, args)` and `AccountService.getAccountConnectionByUser(user, args)` use the built-in connection definitions registered by `AuthModule`. Own browser-session reads do not require administrative permissions; foreign-user and delegated API-key session reads require `session:read`. Application RLS must grant the corresponding SELECT access. Account connections require the owning user session, reject API keys and exclude credential columns. `UserService.listUserAccounts` is removed without an alias.

`SessionService` owns `getSessionConnectionByUser`,
`getSessionImpersonator`, `revokeSession`, and `revokeUserSessions`;
these are no longer exposed by `UserService`. The GraphQL `User.sessions` field
delegates to `SessionService` even though its parent is a user. Safe reads use
the injected request manager and are not in the privileged operation allowlist.
Administrative revocation keeps its existing `session:revoke` checks and
infrastructure-owned authentication context, including impersonation-session
cleanup. `getCurrentAuthenticatedSession` and `listCurrentUserSessions` retain their credential-hydration
contexts; `listCurrentUserSessions` is not the safe GraphQL listing API.

Administrative single-session revocation is now `revokeSession(userOrId, id)`
(formerly `revokeUserSession`). Browser-session operations are named
`revokeCurrentUserSession(id)`, `revokeCurrentUserSessions()`, and
`revokeCurrentUserOtherSessions()`, replacing the former `revokeSession(id)`,
`revokeSessions()`, and `revokeOtherSessions()` methods without compatibility
aliases. GraphQL revocation operations now use the same names as these methods.

Request-bound authentication methods explicitly name the current user:
`verifyCurrentUserPassword`, `changeCurrentUserEmail`,
`changeCurrentUserPassword`, `setCurrentUserPassword`,
`listCurrentUserAccounts`, `linkCurrentUserAccount`, and
`unlinkCurrentUserAccount`. Their former names without `CurrentUser` are removed.
`getCurrentAuthenticatedSession()` replaces `getSession()` and still returns
the authenticated `{ user, session }` pair; `listCurrentUserSessions()` replaces
`listSessions()`. Both retain their infrastructure-owned authentication context.
Better Auth API names, configuration keys, and input properties are unchanged.

User creation, profile/password/role/permission administration, bans, and identity
impersonation live in `AdminUserService` (registered only when `features.admin.enabled` is true),
while `UserService` retains core RLS-scoped user queries, password policy, and
effective permission inspection.
`WorkspaceMemberService` owns member lookups, pagination, profile updates, roles,
permissions, adding/removing members, and leaving a workspace.
`WorkspaceInvitationService` owns invitation lookups, pagination, creation,
acceptance, rejection, and cancellation. Both are exported and injectable through
`AuthModule`; the old methods are removed from `WorkspaceService`, without aliases.
`WorkspaceService` retains workspace queries, lifecycle operations, full workspace
reads. Creating a workspace still
creates its owner in the same transaction; accepting an invitation still creates
its member in the invitation transaction. No service-to-service dependency or
new privileged context is introduced.
The internal email lookup context moves to `WorkspaceMemberService.getUserForWorkspaceMembership`;
acceptance/rejection contexts move to `WorkspaceInvitationService`. Ordinary
member/invitation reads and writes keep request RLS.
`can()` and `authorize()` evaluate the request-scoped
`AuthAbility` directly.
Internal `AuthContextService` synchronizes current-request identity (`User`, `Session`, `ApiKey`, `Workspace`, `SELECTED_WORKSPACE`, `WorkspaceMember`, `AuthAbility`) into `RequestContext` and database RLS, while `UserDeletionService` coordinates atomic deletion across auth-owned entities.
The impersonator relation checks User profile authorization in SessionService;
permission to read a session alone does not reveal its impersonator's profile.

`AuthService.signInEntity` and `signInSocialEntity` return persisted application
users. When a session is issued, its identity, workspace membership, RLS context
and abilities replace the previous request identity before nested selection.
GraphQL registration uses `AuthService.signUpPayload` and returns only
`SignUpPayload { id, token }`, without user relations. A null token does not load
the registered entity or grant authentication. The original DTO-returning
AuthService methods remain available.

## WorkspaceMember API-key creation

`WorkspaceApiKeyService.createWorkspaceApiKey(workspace, { member, ...options })`
accepts an existing member entity or ID. GraphQL accepts `input.memberId`.
Only the caller's own USER member or an active SERVICE_ACCOUNT member in the
selected workspace may own the new key.

The example form defaults to **You**, passing the current member ID. Choosing
**Service account** displays a searchable account dropdown. When `memberId` is
omitted, `createWorkspaceApiKey` creates a service account named after the key
and the credential in one transaction. Existing owners are used without changing
their roles or grants. Automatic creation additionally requires
`workspace-service-account:write`; key creation requires `workspace-api-key:write`.
With explicit key grants, the new account receives `roles: []` and those direct
permissions. With no grants, it uses the configured default workspace role
(MEMBER by default). Any failure rolls back both records.

Empty API-key permissions (`[]`, including explicit `null` normalized to `[]`)
inherit the owning user's or member's complete current permissions. Non-empty
key permissions intersect with the owner's grants. Existing empty-permission
keys follow the same rule. Configured `allowedPermissions` limits explicit
selections; it does not cap inherited owner grants. Restricted credentials
cannot create, read, change, or revoke keys that inherit all owner permissions;
their connection queries also exclude inherited keys.

## Service account permissions

`workspace-member:read` and `workspace-member:write` apply to USER members. SERVICE_ACCOUNT members
use `workspace-service-account:read` and `workspace-service-account:write` for profile reads and
creation, update, and deletion. The default OWNER and ADMIN workspace roles
include both service account permissions; MEMBER does not. WorkspaceMember pagination
and lookup only include types the caller can read.

Changing service account roles or direct permissions also requires
`workspace-member:set-roles` or `workspace-member:set-permissions`, respectively, together with
`workspace-service-account:write`. Grant ceilings still apply. API-key management keeps
its separate `workspace-api-key:read` and `workspace-api-key:write` permissions.

## Scoped management writes

Ordinary API-key update/revoke, user update/delete and role/permission setters,
workspace update/delete, and member update/remove and role/permission setters
retain the request EntityManager's native RLS session. They also retain Service
ability checks, current-user/workspace ownership checks, permission ceilings,
and lifecycle invariants. Services may resolve the authenticated actor from
RequestContext; resolvers need only pass resource IDs and inputs. RLS is defense
in depth, not a substitute for these checks or for correctly configured policies.

Workspace deletion and member profile edits use the target's `delete` and
`update` abilities, respectively, rather than requiring the caller's creator
role. Editing the creator's shared contact fields follows the same rule;
disabling/removing a creator checks the same member write ability as other members.
Any current member may leave, including the last creator; the workspace is retained.
Creator roles can be assigned or replaced through `setWorkspaceMemberRoles`, subject to
`workspace-member:set-roles` ability and permission-grant checks. Multiple owners are allowed; no
dedicated ownership-transfer operation is provided. API-key update/revoke checks both the entity
type and the loaded instance so conditional abilities remain enforced.

API-key writes use `updateUserApiKey(id, input)`,
`updateWorkspaceApiKey(id, input)`, `revokeUserApiKey(id)` and
`revokeWorkspaceApiKey(id)`. The stored owner determines authorization and
permission normalization. User and member management methods accept either an
ID or an entity; `updateWorkspace(id, input)` and `deleteWorkspace(id)`
also accept their existing entity arguments. Passing an ID does not require an
additional read-operation permission, but database SELECT policies still apply.

Apply the example's `Initial → generated schema migrations` before using
these write paths. Custom applications must supply equivalent grants and RLS
policies for their own data-isolation requirements. Default table privileges do not protect individual columns; Services exclude credential hashes and reject API-key ownership changes.
Workspace deletion permanently removes the selected workspace through the request's
RLS-scoped manager. Foreign keys cascade to members, workspace-member API keys, and invitations. Users remain. There is no deletion-specific database
context or restore operation. Successful deletion clears the request's workspace
identity and ability.

Request identity tokens use the entity classes `User`, `Session`, `ApiKey`,
`Workspace` and `WorkspaceMember`. The independent target uses the
`SELECTED_WORKSPACE` Symbol; authentication decorators resolve the class tokens.

Request decorators distinguish `@AuthUser()`, `@AuthSession()`, `@AuthApiKey()`, `@AuthWorkspaceMember()`,
`@AuthWorkspace()` and `@SelectedWorkspace()`. GraphQL retains `currentUser`, `currentSession` and `currentWorkspaceMember`,
with `selectedWorkspace` for selection and `currentWorkspace` for authenticated workspace scope.

All credentials use the `x-workspace` header to select a workspace by UUIDv7 or
slug. When the header is absent, the `workspace` cookie can select by ID or slug.
An empty header clears selection. Workspace keys require explicit selection and retain private grants
only in their owning workspace. Any identity can select a different workspace
for explicitly public resources.

Database request contexts use `app.auth.user.id`, `app.auth.workspace_member.id`,
`app.auth.workspace.id`, and `app.selected.workspace.id`. The selected target does
not grant authentication. Matching active membership or effective system
workspace grants establish the authenticated workspace scope. System API keys
use the `authenticated` role with no user or member identity. Clearing
credentials or membership retains selection for public access; deleting the
selected workspace also clears selection.
`app.auth.workspace_member.id` identifies the active member in the selected workspace for authenticated
requests, including service accounts; it is empty when no active member is present
and is cleared when workspace access or authentication is revoked.
Application permissions are not passed to the database. Services enforce Ability
checks, custom permission names and API-key ceilings. RLS retains identity-based
ownership and workspace isolation, not permission-name
checks. Authenticated User reads/writes and Session reads must go through Services;
direct ORM/SQL access does not enforce those application authorization rules.

Permission identifiers use lowercase `resource:action` names. Catalog membership,
grant ceilings and API-key intersections use exact string equality; invalid
names are rejected rather than case-converted. Auth owns the mappings for
`user:*`, `session:*`, `workspace:*`, `workspace-member:*`, `workspace-service-account:*`, and scoped API-key
permissions by default. Application `buildAbility` callbacks use native CASL and
check the unified effective `permissions` before declaring custom rules.

Scoped user deletion authorizes the root DELETE with Service checks and RLS;
accounts, sessions (including impersonation sessions), personal API keys, memberships (and their workspace-member API keys), and sent invitations are removed atomically by foreign-key cascades. Workspaces, other members' keys, and independent service or system accounts survive.
Generate and apply these constraints; child deletes can be silently filtered by RLS.
Authentication bootstrap,
creation, invitation acceptance, impersonation and credential administration
retain their separate authorized privileged flows.

## Infrastructure-owned execution contexts

Services use Nest constructor injection. Shared `ApiKeyService` owns native credential persistence; the scoped key services retain ownership and permission checks. Internal `AuthContextService` synchronizes request identity, abilities, and RLS into `RequestContext`, which application services read directly via `RequestContext.get` / `RequestContext.getOrThrow`. Identity checks are ordinary utilities called by the relevant services.

Credential lookup, user/workspace creation, invitation acceptance/rejection, impersonation and session administration explicitly call `runAuthQuery` where an isolated database role is required. Ordinary queries and management writes retain request RLS. No service methods are replaced at runtime, and providers do not construct a new service for each call. Factories remain only for optional feature registration and the Better Auth integration. An active scoped transaction cannot be detached or silently bypassed.

The ID-only invitation identity lookup runs after acquiring the workspace lock,
using a fresh identity map and a savepoint on the same connection. It temporarily
uses the connection role to read committed identities, then restores the request
role; rollback restores it on failure. This works with a single-connection pool
and preserves the outer transaction's locks and RLS-protected writes.

Leaving a workspace clears the request's member, workspace, ability and workspace
RLS variables after removal commits. Call it outside externally owned transactions
so later operations cannot reuse the departed membership.

Inject services through `AuthModule` so Nest provides the configured dependencies. Explicit persistence boundaries remain part of the service implementation.

`AdminUserService.impersonateUserSession(id)` and `stopImpersonatingSession()` coordinate session
creation/restoration, authenticate the resulting session, refresh request user,
workspace membership, abilities and RLS, then write browser cookies. GraphQL uses
these entry points so nested fields see the new identity in the same mutation.
Administrative user/session mutations resolve IDs inside their Services using
the action's permission, without requiring an additional user-read permission.

The baseline `Initial → generated schema migrations` also supplies API-key creation
and usage tracking through default INSERT/UPDATE privileges and request RLS.
Services exclude credential hashes from ordinary reads and restrict writable fields;
raw SQL is no longer protected by column-level grants.

## Workspace-visible member profiles

Built-in `WorkspaceMember` owns name/email, and `Workspace.members` / `User.members`
own the inverse collections. Raw ORM collections stay hidden from GraphQL;
connection field resolvers provide authorized pagination.

User members reference a User; service-account members have no User. Each member retains its own `name` and nullable `email`.
These are workspace-visible contact details, initialized from the user's profile
when membership is created. They are independent thereafter: member edits do not
change the user's name or login email, and user edits do not synchronize to members.
Authorized callers may update workspace_member name, email and status; roles and permissions
use dedicated setters. Clearing the member email with `null` does not affect login.
The example displays and filters member fields directly, with exact filters and
prefix searches such as `name:Alice*`, without joining private user profiles.

`WorkspaceMember.user` remains a private User relation, not a source of shared
contact details. Reading another user's profile requires global user-read
authorization in the Service; workspace roles alone do not grant it.
The same boundary applies to `WorkspaceInvitation.inviter`: access to an invitation
does not grant access to the inviter's private profile.

Service-account creation and its options/input exports remain removed without
aliases; there is no member type enum. The example now has a two-step fresh-database
baseline, `Initial → generated schema migrations`, which creates required member user
relations and independent name/email fields directly, without historical columns.

The generated baseline User SELECT policy allows authenticated database roles to
read User rows. Services enforce profile visibility through Ability, including
custom permission names and API-key ceilings. Anonymous reads remain denied.
Direct ORM/SQL reads do not enforce profile privacy; expose User data only through
authorized Services. User writes and Session reads likewise rely on Service
authorization, not permission names in database request variables.

This baseline replaces the previous migration history and is intended for empty
databases. Do not apply it on top of an existing schema or merely clear the migration
history table. Back up existing data and plan a separate data-preserving transition
before upgrading an existing database. Update custom entities, filters and GraphQL
documents together.

## Built-in GraphQL API

Configure `AuthModule` once alongside the application GraphQL module. All standard
resolvers, input types, payloads, and connections are exported from this package.
They reference built-in classes directly; no named-type registration, resolver
factories, or application connection definitions are required. Additional application
field resolvers may target these classes without replacing built-in fields.

## Name search

User, Workspace, WorkspaceMember, SystemAccount and all three API-key connections
search names by token through their existing `query` argument. For example,
`Deployment` matches `Production Deployment`, and Chinese search input uses the
same tokenizer as indexed names. This is word search rather than arbitrary
substring matching. The hidden `searchableName` property is maintained by ORM
creation and name updates and has a native full-text index; it is not a GraphQL
field. The three API-key connections share the ApiKey table and index.
Built-in key mutations and Better Auth bulk user updates maintain search tokens
in the same native write as the name change.

Email fields retain their existing exact/prefix filtering, including
`email:alice*` on users and workspace members. Existing explicit name prefix
queries such as `name:Alice*` also remain supported there. Credentials and their
hashes never participate in name search. Generate schema migrations from your
registered entities before using the new search fields. The example's generated
schema migration is rebuilt from the current definitions for a fresh database.

## Native query migration

- Single-key queries move from root `userApiKey(id)` to `User.apiKey(id)` and from root `apiKey(id)` to `Workspace.apiKey(id)`. They resolve `UserApiKey` and `WorkspaceApiKey`, respectively, with nullable field results and pass their parent to `UserApiKeyService` and `WorkspaceApiKeyService`; mutation authorization is unchanged (see the operation naming migration below). Query through `currentUser { apiKey(id: ...) { id } }` or `selectedWorkspace { apiKey(id: ...) { id } }`. Service authorization, ownership filters, permission ceilings and request RLS remain in effect.
- `users` uses `UserConnectionArgs` / `UserConnection` (first/after or last/before, query/filter/orderBy). `ListUsersInput` and `UserListType` are removed.
- `User.accounts` now returns `AccountConnection!` through `AccountService.getAccountConnectionByUser(user, args)`: use `currentUser { accounts(first: 20) { edges { node { id providerId scopes } } pageInfo { hasNextPage endCursor } } }`. The array shape and `UserService.listUserAccounts` are removed. Account inspection requires the owning browser session; API keys are rejected and credentials are excluded.
- Registration/sign-in payloads reference the built-in `User`, not `AuthUserType`. The entity-oriented AuthService methods establish the newly issued session and refresh RLS and abilities before resolving nested fields. Registration without a session does not authenticate the request; protected nested fields still require authentication.
- `authFetchAccessToken`, `authFetchAccountInfo` and `authRefreshToken` are removed, along with their account-selector input and provider credential result types. No deprecated aliases are retained. Read local account bindings through `User.accounts`; provider integrations can use `AuthService.getAccessToken()`, `refreshToken()` and `getAccountInfo()` server-side. These methods are not exposed by the default GraphQL module.
- Single API-key lookups return null for rows outside the owner/permission scope; mutation authorization is unchanged.

The example migration sequence `Initial → generated schema migrations` enables session/account SELECT policies and uses uniform default table privileges. Column-level database protection is intentionally removed. Apply migrations before deploying the new API. Session administrative reads are authorized by Services through Ability; no application permissions are passed to the database. Passwords, API-key hashes and OAuth/session tokens are excluded by Services from ordinary reads and never exposed as entity fields. Authentication bootstrap and special lifecycle operations retain dedicated privileged paths; ordinary management writes retain request RLS and Service authorization.

### Management mutations

Auth builds its own permission-to-ability mappings in the pure `createAuthAbility` builder;
one `AuthAbility` contains the rules for the current user and optional workspace.
The top-level `buildAbility({ builder, ...context })` receives one context object containing the native CASL
`AbilityBuilder<AuthAbility>` as `builder`, effective `permissions`, and the current identity. Use standard
`can(action, subject, conditions?)`, `cannot(action, subject, conditions?)`, field
rules, and `.because(reason)`. Rules retain CASL declaration order: the last
matching rule wins. The old `AbilityRules` wrapper is removed.

The context's readonly `permissions` is the deduplicated union of effective user
and authenticated-workspace grants after role resolution, feature filtering, and
API-key limits. Check it explicitly when mapping permissions to business rules:

```typescript
buildAbility: ({ builder, permissions, workspace }) => {
  if (workspace && permissions.includes("task:read")) {
    builder.can("read", Task, { workspaceId: workspace.id });
  }
  builder
    .cannot("delete", Task, { archived: true })
    .because("Keep archived tasks");
};
```

Identity fields can be null. `selectedWorkspace` is an independent target and
does not establish authenticated workspace access. The readonly `userPermissions`
and `workspacePermissions` arrays remain available for policies that intentionally
need permission provenance; ordinary rules can use `permissions` alone.

Callbacks run synchronously once per identity snapshot. Auth builds the final
ability from the configured builder; callback return values are ignored and
promises are rejected. The builder is trusted application policy: unconditional
`can("manage", "all")` grants exactly that access, and extensions can override
built-in grants. Custom rules must inspect effective `permissions` and declare
resource conditions to honor credential limits and workspace boundaries.
`@GuardAuthorize()`, `@PreAuthorize()`, `@PostAuthorize()`, `can()`, `authorize()`, and serialized frontend rules consume this same
unified ability. `AuthCoreModule` registers `AuthGuard` globally as `APP_GUARD` automatically (enforcing 401 authentication and `@Public()`). The framework still applies the current member's status-field
restriction after the callback.

### Migrating buildAbility to native CASL

Change the callback to the single context argument `({ builder, permissions, workspace })`.
Replace `can({ user: permission }, action, subject)` and
`can({ workspace: permission }, action, subject)` with an explicit
`permissions.includes(permission)` check followed by `can(action, subject)`.
If equal permission names must have different meanings depending on origin, check
`userPermissions` or `workspacePermissions` explicitly instead of the union.
Move `cannot` after the corresponding `can` when the restriction must win;
restrictions are no longer reordered. Native rule arguments and rule objects are
mutable, so do not retain or mutate the builder after configuration.
Use native `AbilityBuilder<AuthAbility>` in place of the removed `AbilityRules` type.
This is a breaking configuration change; the old binding signature is removed.

`@PreAuthorize` and `@PostAuthorize` replace `@Can` for declarative method-level authorization across Services, REST Controllers, and GraphQL Resolvers. Use `@PreAuthorize("read", User)` (or `@PreAuthorize("read", "Task", "field")`) for synchronous shorthand checks, `@PreAuthorize(({ ability, instance }, id: string) => ...)` for custom pre-execution predicates, `@PostAuthorize("read")` (or `@PostAuthorize(({ ability, instance }, result, ...args) => ...)`) for post-execution read-only entity checks with `null`/`undefined` passthrough, and `RequestContext.run((ctx) => { ctx.set(AuthAbility, ability); ... }, { type: "cron" })` to bind an explicit `AuthAbility` for background jobs or tests. Never use `@PostAuthorize` on `create`/`update`/`delete` mutations—it executes after the method resolves and will not roll back committed writes or side effects; use `@PreAuthorize` plus in-transaction `authorize()` before `flush()` instead. The synchronous configuration requirement above applies to `buildAbility`, not to async authorization predicates.

The exported `can()` and `authorize()` functions read the current request's
`AuthAbility` on every call. Identity and workspace changes take effect on the
next check. `getAuthAbility()` returns that concrete instance when you need rules
or the full CASL API; retrieve it again after identity changes and do not cache it
across requests. Missing request context or prepared ability throws
`ForbiddenException`. With a valid ability, `can()` returns a boolean and
`authorize()` throws when permission is denied.

`authorize()` is also defined on `AuthAbility` itself and works on explicitly
constructed instances outside a request. The standalone `assertCan` and
`getAbility` exports are replaced by `authorize` and `getAuthAbility` without
compatibility aliases. `can` remains available.

The built-in ability denies writing the current member's `status` field, while
preserving permitted profile edits. `WorkspaceMemberService.updateWorkspaceMember` checks each
supplied field before updating and again under the row lock. Frontends should use
`ability.can("write", member, "status")` for enable/disable actions.

Personal keys use `user-api-key:read/write`; member keys use
`workspace-api-key:read/write`. Write covers creation, updates, enabling/disabling,
and deletion without granting reads.
User administrators and workspace owners inherit them; ordinary users and
workspace administrators require explicit role or direct grants. Existing
ownership checks and self-service operations remain enforced by Services.

The `userRoles` and `workspaceRoles` queries return `{ role, grantable }` objects;
`userPermissions` and `workspacePermissions` return `{ permission, grantable }`.
`userApiKeyPermissions` and `workspaceApiKeyPermissions` also return
`{ permission, grantable, default }` entries. `grantable` includes the API-key
allowlist and issuer's grant ceiling; `default` reflects configured defaults.
Editors preselect only `default && grantable`. `workspace-member:invite` allows querying,
creating, and canceling workspace invitations; it does not grant member writes.
Accepting or rejecting one's own invitation requires the recipient's user session,
not invitation management permission.

Configure these independently with `features.apiKey.user` and `features.apiKey.workspace`, each
containing `defaultPermissions` and `allowedPermissions`. Defaults are empty;
omitted allowlists permit the scope's catalog, while `allowedPermissions: []` permits no explicit selections. Empty key `permissions` inherit the owner's complete grants.
User keys support both catalogs; member keys only support workspace grants.

Module permission catalogs and role maps extend built-in defaults. Same-name
role grants are merged; custom permissions are not automatically granted to
built-in roles. Empty additions preserve defaults. Entity `set*` mutations still
replace stored roles or direct permissions; API-key `allowedPermissions` remains
an explicit ceiling.

Configuration catalogs are immutable snapshots reused by startup validation,
GraphQL enums, and Services. Configure them before module initialization; change
stored user/member roles or direct grants through Services at runtime instead
of mutating module options. Request identity changes still invalidate effective
permission snapshots and rebuild abilities.

Role and permission values remain GraphQL enums. These catalogs retain all configured
options and mark the current principal's grant ceiling, including API-key restrictions.
They do not authorize changes to a particular target. Disable unavailable new grants
in the UI and validate complete replacement lists; mutation Services still enforce
target-specific abilities. `workspaceAssignableRoles` has been removed.
`AdminUserService` and `WorkspaceMemberService` expose these same option shapes through
`listRoles()` and `listPermissions()`, using configured string values internally.
The previous `AuthRole { name, permissions }` catalog shape is no longer exposed.

`createUser`, `updateUser`, `setUserRoles`, `setUserPermissions`, `banUser`, and
`unbanUser` return operation-specific payloads containing only `id`. Refetch
authorized user fields separately after success instead of selecting self-only
relations on an administrative mutation result.
`acceptWorkspaceInvitation` returns `AcceptWorkspaceInvitationPayload { id, memberId, workspaceId }`,
without inviter/profile relations. Select that workspace in the next request
before querying membership details. Domain Services still return entities and
retain their authorization checks.

Resolvers pass resource IDs and inputs to Services, which enforce abilities,
resource ownership, current-workspace restrictions and lifecycle invariants
using request context as needed. Ordinary writes also retain database RLS;
removing actor arguments does not remove Service authorization.

`updateWorkspace(id: ID!, input: UpdateWorkspaceInput!)`,
and `deleteWorkspace(id: ID!)`
now require an explicit workspace ID, which must match the selected workspace.
User management mutation names and inputs are unchanged; see the naming migration below for member API keys.
API-key update/delete Service methods no longer take user/workspace arguments.

`createWorkspace` returns `CreateWorkspacePayload { id: ID! }` and
`deleteWorkspace` returns `DeleteWorkspacePayload { id: ID! }`, not `Workspace`.
These payloads expose no entity or relation fields. Creation does not change the
current request's workspace, abilities, or RLS context; select the returned ID
in a subsequent request to query the new workspace. Deletion returns only its ID
without querying relations of a now-hidden workspace. `updateWorkspace`, member
create/update/role/permission mutations, and invitation create/reject/cancel
mutations also return dedicated ID-only payloads. Query the affected resource
separately with the caller's read permissions.
Clients must remove selections such as `name` or `members` from
these mutation results and regenerate their GraphQL types.

`CreateWorkspaceInput` accepts an optional unique `slug` of 3–30 characters.
When omitted, the backend generates a random 30-character slug. It can be
changed later with `updateWorkspace` or in workspace settings. It starts
with a lowercase ASCII letter and can contain lowercase letters, digits and
single hyphens between them. Auth validates the format and length with Zod.
A database `CHECK` constraint enforces the same length and ASCII format for
workspace slugs, including direct SQL writes. MikroORM owns the constraint
through entity metadata and generates its name automatically.
When upgrading an existing database, add the `text` column as nullable with a
unique constraint, backfill a valid slug per workspace, then enforce `NOT NULL`.
For example, generate random eight-character slugs and retry on collisions.

`workspace(id: ID, slug: String)` requires exactly one argument and uses the
same read authorization for either selector. The administration `user(id: ID!)`
query continues to identify users by ID.

`workspaceExists(slug: String!)` requires permission to create a workspace. It
returns true when the normalized slug is already in use and rejects invalid
input. The database unique constraint resolves competing writes.

`deleteUser` and `removeWorkspaceMember` likewise return `DeleteUserPayload` and
`RemoveWorkspaceMemberPayload`, each containing only `id: ID!`. `leaveWorkspace` returns
`LeaveWorkspacePayload { memberId: ID! }`, identifying the removed member, not
the workspace. Service return values and authorization are unchanged.
Remove entity-field selections from these mutation results. When evicting a
normalized client cache entry, use the original entity type (`User` or `WorkspaceMember`)
with the returned ID, not the payload's `__typename`.

### Authentication operation naming

Authentication operations no longer use the `auth` prefix. Current-user actions
explicitly include `CurrentUser`; administrative actions do not use an `admin`
prefix. Old operation names are removed, not retained as aliases.

| Previous operation          | Current operation                |
| --------------------------- | -------------------------------- |
| `authSocialProviders`       | `socialProviders`                |
| `authSignUp`                | `signUp`                         |
| `authSignIn`                | `signIn`                         |
| `authSignInSocial`          | `signInSocial`                   |
| `authSignOut`               | `signOut`                        |
| `authSendVerificationEmail` | `sendVerificationEmail`          |
| `authRequestPasswordReset`  | `requestPasswordReset`           |
| `authResetPassword`         | `resetPassword`                  |
| `authUpdateUser`            | `updateCurrentUser`              |
| `authDeleteUser`            | `deleteCurrentUser`              |
| `authChangeEmail`           | `changeCurrentUserEmail`         |
| `authChangePassword`        | `changeCurrentUserPassword`      |
| `authSetPassword`           | `setCurrentUserPassword`         |
| `authLinkSocialAccount`     | `linkCurrentUserAccount`         |
| `authUnlinkAccount`         | `unlinkCurrentUserAccount`       |
| `authRevokeSession`         | `revokeCurrentUserSession`       |
| `authRevokeSessions`        | `revokeCurrentUserSessions`      |
| `authRevokeOtherSessions`   | `revokeCurrentUserOtherSessions` |
| `revokeUserSession`         | `revokeSession`                  |

`revokeUserSessions(userId)` remains the administrative bulk operation.
Input/output type names, arguments, authorization, and behavior are unchanged
by this naming change. In particular, `AuthChangePasswordInput.revokeOtherSessions`
remains a password-change option. Update client documents and regenerate types.

### Target argument naming

GraphQL arguments identifying the operation's target use `id: ID!`:
`acceptWorkspaceInvitation(id)`, `rejectWorkspaceInvitation(id)`, `cancelWorkspaceInvitation(id)`,
`revokeCurrentUserSession(id)`, `unlinkCurrentUserAccount(id)`, and
`revokeSession(userId, id)`. The exported `UserIdInput` also uses `id`, not
`userId`. The old argument names are not retained as aliases. Service signatures
are unchanged, including the account-unlinking adapter's `accountId` property.
Related identifiers remain explicit: `revokeSession.userId` checks ownership,
`revokeUserSessions.userId` selects whose sessions to revoke.
Workspace owner roles use `setWorkspaceMemberRoles(id, input)` like other roles; multiple
owners are allowed, with ability and permission-grant checks enforced by the Service.

Apply `Initial → generated schema migrations` to the example database.
Custom applications need equivalent write policies and atomic user-dependent
cleanup, as described in the auth package's scoped management writes section.

User/session administration, invitation cancellation/rejection pass target IDs to Services instead of fetching targets in Resolvers.
Services enforce the operation's own permissions; a separate read-operation
permission is not required merely to invoke a mutation.

Impersonation mutations delegate to `AdminUserService.impersonateUserSession(id)` and
`stopImpersonatingSession()`. They refresh request identity, abilities and native RLS
before nested fields resolve, in addition to updating browser cookies.

Domain Services use injected `this.em` throughout. `AuthModule` infrastructure
owns special authentication/lifecycle contexts; ordinary operations retain
Service checks and request RLS. The fresh-database
`Initial → generated schema migrations` includes grants for RLS-scoped API-key creation
and usage tracking.

## Operation naming migration

This is a breaking schema change; no deprecated aliases are retained:

| Removed name                     | Replacement                                                         |
| -------------------------------- | ------------------------------------------------------------------- |
| `createApiKey`                   | `createWorkspaceApiKey`                                             |
| `updateApiKey`                   | `updateWorkspaceApiKey`                                             |
| `deleteApiKey` / `delete*ApiKey` | `revokeUserApiKey` / `revokeWorkspaceApiKey` / `revokeSystemApiKey` |
| `currentAuthSession`             | `currentSession`                                                    |
| `removeWorkspace`                | `deleteWorkspace`                                                   |

GraphQL exposes `UserApiKey`, `WorkspaceApiKey`, and `SystemApiKey`. Each scope has its own connection/filter/order, `Create*ApiKeyResult`, inputs and permission enum. For example, `WorkspaceApiKey.permissions` uses `WorkspaceApiKeyPermission` for both input and output. Services validate grants against that scope’s catalog and delegation ceiling; stored permission identifiers remain unchanged.

API-key enums cover the full scope catalogs, independently of the current grant
allowlist, so existing keys remain readable after the allowlist is tightened.
WorkspaceMember keys may carry `workspace-member:invite` to read and cancel invitations.
Creating an invitation also requires a user as sender; use a personal API key
for invitation creation.

Update operation documents, ability subject mappings, and generated client types together. The example uses a fresh-database baseline: infrastructure initialization followed by a MikroORM-generated schema that creates the shared API-key table and system accounts directly.

Authentication and successful-use tracking are internal infrastructure responsibilities. Credential lookup queries the shared `api_key` table by hash and restricts matches to enabled identity kinds. `@AuthApiKey()` returns request credential metadata; use the scoped services to mutate credentials.

## Removed collection APIs

`UserService.listUsers`, `SessionService.listUserSessions`, and
`WorkspaceService.getFullWorkspace` have been removed without aliases, along with
`ListUsersOptions`, `ListUsersResult`, and `FullWorkspace`. Use
`getUserConnection`, `getSessionConnectionByUser`, and the member/invitation
connection methods instead. `listCurrentUserSessions` remains an internal
credential-hydration helper for session revocation, not a GraphQL listing API.

## Internal BetterAuth integration

`AuthModule` owns Nest provider registration and HTTP middleware wiring.
`core/create-auth-instance.ts` validates options, resolves environment/default
precedence with the existing config helpers, and constructs the BetterAuth instance.
`core/better-auth-adapter.ts` derives the auth/session API surface from that
factory's upstream type and owns the untyped injection boundary. Update this boundary
when changing the BetterAuth integration instead of adding service-local API declarations.

Application services retain their public options/results, identity and transaction rules.
They normalize upstream results and use `applyAuthResponseCookies` to forward response
cookies; session cookie creation remains in `SessionService`. Services explicitly call
`runAuthQuery` where authentication persistence needs an isolated database scope.
Nest providers no longer replace service methods or reconstruct services per call.

Internal `AuthContextService` handles request identity, Ability, and database-scope
synchronization into `RequestContext`, so singletons hold no user-specific state.
Application services read current request identity directly via `RequestContext.get` /
`RequestContext.getOrThrow` (or controller/resolver parameter decorators).
Domain services validate ownership and persist changes before publishing their identity
effects; shared credential writes live in the injected `ApiKeyService`. Pure permission
builders and identity assertions remain functions.

## Independent system accounts and shared credential storage

MikroORM uses single-table inheritance (STI) for `api_key`. Credential hashes stay globally unique. The database requires exactly one owner foreign key matching `kind`.

| Persistence class       | `kind`             | Relation        | Foreign key         | GraphQL and CASL view |
| ----------------------- | ------------------ | --------------- | ------------------- | --------------------- |
| `UserApiKeyEntity`      | `user`             | `user`          | `user_id`           | `UserApiKey`          |
| `WorkspaceApiKeyEntity` | `workspace_member` | `member`        | `member_id`         | `WorkspaceApiKey`     |
| `SystemApiKeyEntity`    | `system_account`   | `systemAccount` | `system_account_id` | `SystemApiKey`        |

Create keys through the scoped services. Direct ORM readers can query an enabled subtype or the shared `ApiKey` root. Use the mapped relation and `kind` for filters. The `owner` and `ownerType` getters expose the loaded identity to request consumers.

```typescript
import { UserApiKeyEntity } from "@nest-boot/auth";

const keys = await em.find(
  UserApiKeyEntity,
  { user: userId },
  { exclude: ["key"] },
);
```

For existing databases, review the generated migration before applying it. Preserve the old discriminator values in `kind`. For each enabled owner, convert its stored generated column to a regular column with `DROP EXPRESSION` and rename it according to the table above. Replace the old policy, indexes and checks, then drop `owner_id` after verifying the owner IDs. The project manager example ships a fresh baseline for empty databases.

A User with an administrator role and the explicit `system-account:read/write` and `system-account-api-key:read/write` permissions manages system identities. Management requires a human user session; user, member and system API keys cannot issue system credentials. Use `SystemAccountService` for create/read/paginate/update/delete and `SystemApiKeyService` for key lifecycle operations. GraphQL exposes `systemAccounts`, `systemAccount`, `createSystemAccount`, `updateSystemAccount`, `deleteSystemAccount`, `systemApiKey`, and the corresponding key mutations. `User.apiKeys`, `WorkspaceMember.apiKeys`, and `SystemAccount.apiKeys` return their own scoped connections. Root `workspaceApiKeys` and `systemApiKeys` provide aggregate lists. GraphQL exposes nullable `UserApiKey.user`, `WorkspaceApiKey.member`, and `SystemApiKey.systemAccount`, with separate identity authorization and self-profile access. Inaccessible identities return null. Disabled credential APIs introduce no schema dependencies; keys expose no generic owner union or redundant identity ID fields.

SystemAccount holds a name, enabled state, explicit permission ceiling and creator audit reference. A workspace service account remains a WorkspaceMember with `type: SERVICE_ACCOUNT`; it is separate from this platform identity. Creator references use `ON DELETE SET NULL`, so deleting a creator does not delete the system account or its keys.

```graphql
mutation {
  createSystemAccount(
    input: {
      name: "Reporting integration"
      permissions: [USER__READ, WORKSPACE__READ_ANY]
    }
  ) {
    id
  }
}
```

Create its credential with `createSystemApiKey(input: { systemAccountId, name, permissions })` and send the returned plaintext as `Authorization: Bearer <key>`. The plaintext is returned once; metadata queries never return its hash or plaintext. The default prefix is `sys_`, configurable through `features.apiKey.system.defaultPrefix`. Its `allowedPermissions` and `defaultPermissions` follow the existing scoped configuration shape.

Omitting `systemAccountId` creates an account with the key's name and normalized
grants in the same transaction. This requires both `system-account:write` and
`system-account-api-key:write`; using an existing account does not require creating
or updating that account. The frontend submits one mutation and retains no partial
account state. A failed creation can be retried with edited fields without leaving
an account behind. Both owner-creation services use native `REQUIRED` transaction
propagation to join the credential transaction.

System-key grants are the intersection of the account's current permissions, the key's explicit permissions and the configured key allowlist. An empty system-key grant list grants nothing. Disabling the account invalidates every owned key on subsequent requests; revoking or expiring one key affects that key. System authentication creates no User, WorkspaceMember or selected-workspace identity.

The built-in system catalog is `user:read`, `user:update`, `user:delete`, `workspace:read-any`, `workspace:update-any`, and `workspace:delete-any`. Existing user operations enforce their User ability grants. Workspace platform operations are separate: `workspaces`, `platformWorkspace(id)`, `updatePlatformWorkspace(id, input)`, and `deletePlatformWorkspace(id)`. Ordinary membership-scoped APIs retain their existing checks. Workspace grants are ineffective when workspace features are disabled. No system grant automatically authorizes arbitrary business tables.

Each enabled subtype declares a direct `ON DELETE CASCADE` foreign key. Deleting a `User`, `WorkspaceMember`, `SystemAccount`, or `Workspace` cascades deletion to its owned `api_key` rows. Audit actor references use feature-gated Exclusive Arc nullable foreign-key columns (`created_by_user_id` / `last_modified_by_user_id` / `revoked_by_user_id` and `created_by_workspace_member_id` / `last_modified_by_workspace_member_id` / `revoked_by_workspace_member_id`) with `ON DELETE SET NULL` and database `CHECK` constraints (`api_key_actor_scope_check`, `api_key_last_modified_by_check`, `api_key_revoked_by_check`), so deleting an actor never cascade-deletes keys owned by another member, workspace service account, or system account. GraphQL exposes permission-checked `createdBy`, `lastModifiedBy`, and `revokedBy` (`User` on `UserApiKey` and `SystemApiKey`, `WorkspaceMember` on `WorkspaceApiKey`, without a raw `createdById` scalar) alongside `lastModifiedAt` (updated only on creation, metadata updates, and first revocation—never on `lastUsedAt` usage tracking), plus connection filter aliases `created_by_id`, `last_modified_by_id`, `revoked_by_id` and filterable/sortable `last_modified_at`. Authentication reloads the owner and rejects missing, disabled, or banned identities. After validating the key and its owner, the authentication service updates `lastUsedAt` through the injected API key repository before business processing starts. A later business transaction rollback preserves the timestamp.

System credentials and accounts are unavailable to request-role SQL; their management services require an administrator session.

The example client manages credentials under `/admin/api-keys` and independent system accounts under `/admin/system-accounts`. Creating a key can select an existing enabled account or create one with the key name and selected permissions, matching workspace service-account key creation. Secrets are displayed once. `systemApiKeys` lists system credentials across accounts, and `systemApiKeyPermissions` returns configured key choices bounded by issuer grants and an optional account ceiling; pass `apiKeyId` to inspect an existing key’s account ceiling without exposing its owner. Supplying both `apiKeyId` and `systemAccountId` is rejected. `systemAccountPermissions` lists account grants; `SystemAccount.apiKeyPermissions` provides account-scoped key choices. Re-enabling a system account validates its resulting delegation ceiling. All management operations require an administrator session and the corresponding Ability permissions.

GraphQL permission field resolvers omit stored values absent from the current enum catalog for `User`, `WorkspaceMember`, `SystemAccount` and all three API-key types. They do not rewrite stored grants or authentication permissions. In particular, a key whose grants are all retired remains restricted even though its GraphQL permission list is empty.

API-key editors submit only changed permission fields. Metadata-only user/workspace key updates preserve retired grants, while expiration changes still validate permission ceilings. Role grantability and role assignment use the same enabled-feature permission set as the issuer, so disabled credential features do not prevent delegating otherwise authorized admin or workspace-owner roles.

API keys use `revokedAt: Date | null` instead of an `enabled` column or single-key deletion mutations (`deleteUserApiKey`, `deleteWorkspaceApiKey`, and `deleteSystemApiKey` are removed). `revokeUserApiKey`, `revokeWorkspaceApiKey` and `revokeSystemApiKey` record the first server-generated revocation timestamp and actor (`revokedBy` and `lastModifiedAt` / `lastModifiedBy`) and retain the row for audit until its owning identity is deleted. Revocation is permanent, idempotent under concurrent calls, and places the key in a strictly read-only terminal state: any subsequent `update*ApiKey` call is rejected with `API key is revoked`, and update inputs expose neither `enabled` nor `revokedAt`. Revoking the authenticating credential clears request authorization only after the database write succeeds. Authentication refreshes stored key state before accepting it. The client renders revoked keys as read-only and offers neither an enable/disable toggle nor a single-key delete action.

Persistence services and the injected `ApiKeyService` work with native `ApiKey` records, including native records queried without their hash. The discriminator identifies the concrete owner relation. Public service results are projected into `UserApiKey`, `WorkspaceApiKey` or `SystemApiKey` DTOs, while committed request identities store detached `ApiKey` entities without their `key` hash directly in `RequestContext`. Use these concrete DTO types or `ApiKey` directly instead of the removed identity alias `ApiKeyMetadata<T>`.

Services publish request identity changes directly after successful persistence. Updating or revoking the authenticating API key requires execution outside externally owned transactions, matching the restrictions for current User/WorkspaceMember authorization changes and workspace exit. Administrative revocation of the current session and platform changes to the selected workspace follow the same rule, including transactions without RLS. Other credentials and workspaces can still be changed inside transactions. There is no transaction subscriber, deferred identity queue or Nest event bus.

All three key creation paths authorize the resulting record, mandatory name/grant fields, and any supplied expiration or prefix before persisting. Omitted optional fields use server defaults without requiring write access to override them.

Shared key updates and revocations use atomic SQL writes and detached result records. They do not dirty the caller's managed entities, preventing an outer flush from replaying changes rolled back to a savepoint. All three key scopes enforce instance and requested-field authorization before the write.
