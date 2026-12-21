---
name: nest-boot-row-level-security
description: Design, migrate, audit, and verify PostgreSQL and PGlite native Row-Level Security (RLS) in Nest Boot v8 with @nest-boot/database, @nest-boot/auth, and MikroORM 7.2. Use when declaring @Entity({ policies }), composing mixinWorkspace / mixinUser / mixinWorkspaceMember / mixinTenant / mixinSoftDelete, configuring fail-closed DatabaseModuleOptions.session, handling app.auth.* session variables, scoping background queue/CLI forks with RequestContext.run, or testing tenant isolation under restricted database roles.
---

# Nest Boot row-level security

## Establish the database scope

- Run `nb database migration init` once to provision `anonymous` and `authenticated` and their privileges. Test policies under both roles. Owners normally bypass RLS and privileged connection checks alone cannot prove isolation.
- `AuthModule` starts HTTP forks as `anonymous` with empty identity variables. Add independent variables with `DatabaseSession.setVariables()` in root context middleware ordered `before: ["database"]`. Give workers an explicit scope for tenant operations. Only trusted tasks should use the base connection role.
- Before changing identity, finish reads and commit writes. Auth replaces the request manager, so reload entities through injected repositories. For scoped tasks, bind `em.fork({ session })` inside a child `RequestContext.run()` before opening the transaction. This supplies database visibility only. CASL still needs its own identity.
- Execute raw SQL through the repository's `SqlEntityManager.execute()`. Direct connection calls bypass session settings.

## Choose policies

Match each mixin to its composite foreign key decorator and session variable.

| Scope         | Mixin                  | Relation                    | Variable                       |
| ------------- | ---------------------- | --------------------------- | ------------------------------ |
| Workspace     | `mixinWorkspace`       | `@WorkspaceManyToOne`       | `app.auth.workspace.id`        |
| Member        | `mixinWorkspaceMember` | `@WorkspaceMemberManyToOne` | `app.auth.workspace_member.id` |
| User          | `mixinUser`            | `@UserManyToOne`            | `app.auth.user.id`             |
| Custom tenant | `mixinTenant`          | `@TenantManyToOne`          | `app.tenant.id` by default     |

Each scoped relation maps its public Ref by ID. A hidden mapping supplies the composite foreign key. Use the decorator’s `index: true` for a composite index, or list the scope explicitly in separate indexes and unique constraints, e.g. `@Unique({ properties: ["issue", "workspace", "file"] })`.

`app.selected.workspace.id` is an unverified target. Use the verified workspace for access. Service accounts can lack a user ID. For UUID keys, cast optional settings with `nullif(current_setting('app.auth.workspace.id', true), '')::uuid`. For configurable keys use `primaryKeySql(() => WorkspaceMember, (columns, type) => ...)` to cast the setting to the mapped type.

Permissive policies combine with OR. Restrictive policies narrow that result with AND. Scope each policy to the intended command so reads cannot grant writes. Keep metadata caching disabled for policy callbacks. Verify allowed and denied reads and writes, including cross-tenant relations.

## References

- [RLS Policies, Mixins, Child Contexts & Verification](references/policies-and-sessions.md)
