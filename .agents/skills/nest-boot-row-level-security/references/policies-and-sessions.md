# RLS Policies, Mixins, Child Contexts & Verification

## 1. Initial HTTP database session

`AuthModule` registers `"auth-session"` before `"database"` and calls `DatabaseSession.add()` with the initial HTTP session. The first HTTP fork uses `anonymous` and empty `app.auth.*` and `app.selected.workspace.id` settings. Auth owns those values even when a workspace header or cookie is present. Authentication and revocation preserve unrelated application variables.

Use a distinct name per feature. Registering a name twice replaces the earlier handler. Import `RequestContextModule` in the feature module and register middleware in its constructor. `DatabaseModule.forFeature()` has no `session` option.

```ts title="src/app/audit/audit.module.ts"
import { DatabaseSession } from "@nest-boot/database";
import {
  RequestContextMiddlewareManager,
  RequestContextModule,
} from "@nest-boot/request-context";
import { Module } from "@nestjs/common";

@Module({ imports: [RequestContextModule] })
export class AuditModule {
  constructor(
    requestContextMiddlewareManager: RequestContextMiddlewareManager,
  ) {
    requestContextMiddlewareManager.use(
      "audit-session",
      (ctx, next) => {
        if (ctx.type === "http") {
          DatabaseSession.setVariables({ "app.audit.request_id": ctx.id });
        }
        return next();
      },
      { before: ["database"] },
    );
  }
}
```

The `"database"` middleware merges all contributions and the optional synchronous `DatabaseModuleOptions.session` result into one initial fork. Returning `undefined` adds nothing. A second role or a duplicate variable name (case-insensitive) throws before the fork. Without Auth, set a role with `DatabaseSession.setRole()` or contribute both settings with `DatabaseSession.add({ role, variables })`.

Use `{ after: ["database"] }` to read the request manager. `DatabaseSession.get()` returns a snapshot of pending settings before the fork and of the active manager's session afterward. Writes through `DatabaseSession` throw after the fork or in a child context. Hiding `User` in a child context does not change its database role.

## 2. Composing Built-In Scope Mixins & Custom Restrictive Policies

`mixinWorkspace(BaseEntity)` adds `workspace: Opt<Ref<Workspace>>`, `UNIQUE (workspace_id, id)` (enabling `@WorkspaceManyToOne` same-workspace composite FKs), a SQL column default reading `app.auth.workspace.id`, and a permissive `authenticated` workspace policy. Omit the workspace column or use SQL `DEFAULT` for session assignment. The policy rejects an explicit SQL `NULL`.

When a table has finer-grained visibility inside a workspace (for example, shared workspace skills vs personal member skills), layer a `type: "restrictive"` policy using the `columns` callback parameter so database column names stay refactor-safe:

```ts
import { type Ref, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import {
  mixinWorkspace,
  WorkspaceMember,
  WorkspaceManyToOne,
} from "@nest-boot/auth";
import { BaseEntity, withPrimaryKeyType } from "@nest-boot/database";

@Entity({
  policies: [
    {
      name: "agent_skill_member_scope",
      type: "restrictive",
      command: "all",
      roles: ["authenticated"],
      using: withPrimaryKeyType(
        () => WorkspaceMember,
        (columns, type) =>
          `${columns.member} is null or ${columns.member} = nullif(current_setting('app.auth.workspace_member.id', true), '')::${type}`,
      ),
      check: withPrimaryKeyType(
        () => WorkspaceMember,
        (columns, type) =>
          `${columns.member} is null or ${columns.member} = nullif(current_setting('app.auth.workspace_member.id', true), '')::${type}`,
      ),
    },
  ],
})
export class AgentSkill extends mixinWorkspace(BaseEntity) {
  @Property({ type: t.string })
  name!: string;

  @WorkspaceManyToOne(() => WorkspaceMember, {
    nullable: true,
    deleteRule: "cascade",
  })
  member: Ref<WorkspaceMember> | null = null;
}
```

## 3. Scoping Background Workers & Child `RequestContext.run` Blocks

Each queue processor and CLI invocation gets its own root `RequestContext`. For work that runs as the authenticated submitter, use [`@RunAsSubmitter()`](../../nest-boot-queue/SKILL.md). Auth middleware restores the database session and restricted ability before the processor runs.

For a plain system job or CLI command, validate the tenant scope independently and fork a tenant-scoped `EntityManager` before opening any transaction.

```ts
import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

const current = this.em.getContext(false);
if (current.isInTransaction()) {
  throw new Error(
    "Choose the database RLS scope before starting a transaction",
  );
}

const scopedEm = current.fork({
  session: {
    role: "authenticated",
    variables: {
      "app.auth.user.id": "",
      "app.auth.workspace.id": verifiedWorkspaceId,
      "app.auth.workspace_member.id": "",
      "app.selected.workspace.id": verifiedWorkspaceId,
    },
  },
});

await RequestContext.run(async (ctx) => {
  // RequestContext.run automatically creates an isolated child context when active
  ctx.set(EntityManager, scopedEm);
  await scopedEm.transactional(async () => {
    // All repository and SqlEntityManager queries inside here run under `authenticated` + verifiedWorkspaceId
  });
});
```

> Note: Replacing `EntityManager` in a child `RequestContext` only changes PostgreSQL RLS visibility; it does **not** populate `User`, `Workspace`, `WorkspaceMember`, or `AuthAbility` tokens in `RequestContext`. Also note that `@nest-boot/job-history`'s built-in `JobEntity` (`job` table) intentionally does not use PostgreSQL RLS—`JobService` enforces `JobHistoryModule.forFeature()` and user/workspace/admin ownership in application code.

## 4. Migration & E2E Verification Checklist

1. Generate and check migrations with `nb database migration create` and `nb database migration check`. Inspect generated SQL to verify `ENABLE ROW LEVEL SECURITY` and `CREATE POLICY` statements (MikroORM 7.2 introspects existing policies and will drop unmanaged policies unless `schemaGenerator.ignorePolicies` is configured).
2. Test against a real PostgreSQL or PGlite database using the `anonymous` and `authenticated` roles—never treat queries run under a superuser or table-owner connection without session role switching as proof that RLS works.
3. Cover four cases in E2E tests:
   - Unauthenticated / empty workspace variable returns zero rows and rejects writes.
   - Matching tenant reads and writes succeed.
   - Cross-tenant reads return empty/404 and cross-tenant composite FK references (`@WorkspaceManyToOne`) are rejected.
   - Concurrent requests or sequential queue jobs do not leak session variables across `RequestContext` boundaries.
