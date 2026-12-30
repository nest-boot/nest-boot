---
name: nest-boot-row-level-security
description: Design, migrate, audit, and verify PostgreSQL and PGlite native Row-Level Security (RLS) in Nest Boot v8 with @nest-boot/database, @nest-boot/auth, and MikroORM 7.2. Use when declaring @Entity({ policies }), composing mixinWorkspace / mixinUser / mixinWorkspaceMember / mixinTenant / mixinSoftDelete, configuring fail-closed HTTP sessions with DatabaseSession and optional DatabaseModuleOptions.session, handling app.auth.* session variables, scoping background queue/CLI forks with RequestContext.run, or testing tenant isolation under restricted database roles.
---

# Nest Boot row-level security

## Establish the database scope

- Run `nb database migration init` once to generate the initial role migration. Register the migration index in the CLI and apply it with `nb database migration up`. For a restricted migration account, [pre-provision both roles and grants](../nest-boot-database/references/migrations.md#migration-workflow) before applying it. Verify the session switches to `anonymous` or `authenticated`. Table owners normally bypass RLS and roles with `BYPASSRLS` always do.
- Before the database fork, `AuthModule` seeds `DatabaseSession` with `anonymous` and empty identity settings for HTTP requests and authorized jobs. Add variables with `DatabaseSession.setVariables()` before `next()` in [root middleware](references/policies-and-sessions.md) ordered `before: ["database"]`. Use [@RunAsSubmitter()](../nest-boot-queue/SKILL.md) for tasks that require the submitter’s identity. Scope plain system jobs explicitly.
- Before changing identity, finish reads and commit writes. Auth replaces the request manager, so reload entities through injected repositories. For scoped tasks, bind `em.fork({ session })` inside a child `RequestContext.run()` before opening the transaction. This supplies database visibility only. CASL still needs its own identity.
- If raw SQL is necessary, use `this.em.execute()` in the repository. Direct connection and driver calls can bypass the session.

## Choose policies

Match each mixin to its composite foreign key decorator and session variable.

| Scope         | Mixin                  | Relation                    | Variable                       |
| ------------- | ---------------------- | --------------------------- | ------------------------------ |
| Workspace     | `mixinWorkspace`       | `@WorkspaceManyToOne`       | `app.auth.workspace.id`        |
| Member        | `mixinWorkspaceMember` | `@WorkspaceMemberManyToOne` | `app.auth.workspace_member.id` |
| User          | `mixinUser`            | `@UserManyToOne`            | `app.auth.user.id`             |
| Custom tenant | `mixinTenant`          | `@TenantManyToOne`          | `app.tenant.id` by default     |

Each scoped relation maps its public Ref by ID. A hidden mapping supplies the composite foreign key. Use the decorator’s `index: true` for a composite index, or list the scope explicitly in separate indexes and unique constraints, e.g. `@Unique({ properties: ["issue", "workspace", "file"] })`.

`app.selected.workspace.id` is an unverified target. Use the verified workspace for access. Service accounts can lack a user ID. For UUID keys, cast optional settings with `nullif(current_setting('app.auth.workspace.id', true), '')::uuid`. For configurable keys use `withPrimaryKeyType(() => WorkspaceMember, (columns, type) => ...)` to cast the setting to the mapped type.

Permissive policies combine with OR. Restrictive policies narrow that result with AND. Scope each policy to the intended command so reads cannot grant writes. For policy callbacks, keep the default `metadataCache: { enabled: false }` because the cache cannot serialize functions. Verify allowed and denied reads and writes, including cross-tenant relations.

## References

- [RLS Policies, Mixins, Child Contexts & Verification](references/policies-and-sessions.md)
