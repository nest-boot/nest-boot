# RLS Policies, Mixins, Child Contexts & Verification

## 1. Fail-Closed HTTP Session Factory

Initialize HTTP request forks as `anonymous` so unauthenticated endpoints or early queries never accidentally run as the privileged migration connection role:

```ts
import type { ForkOptions } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

export function createSessionContext(): ForkOptions["session"] {
  if (RequestContext.current().type !== "http") {
    return undefined;
  }
  return {
    role: "anonymous",
    variables: {
      "app.auth.user.id": "",
      "app.auth.workspace_member.id": "",
      "app.auth.workspace.id": "",
      "app.selected.workspace.id": "",
    },
  };
}
```

Pass `session: createSessionContext` in `DatabaseModule.forRootAsync({ driver: PostgreSqlDriver, useFactory: () => ({ session: createSessionContext }) })`.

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
import { BaseEntity, primaryKeySql } from "@nest-boot/database";

@Entity({
  policies: [
    {
      name: "agent_skill_member_scope",
      type: "restrictive",
      command: "all",
      roles: ["authenticated"],
      using: primaryKeySql(
        () => WorkspaceMember,
        (columns, type) =>
          `${columns.member} is null or ${columns.member} = nullif(current_setting('app.auth.workspace_member.id', true), '')::${type}`,
      ),
      check: primaryKeySql(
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

Queue processors (`@nest-boot/queue`) and CLI commands (`@nest-boot/command`) run in their own root `RequestContext`, but HTTP user/workspace auth does not carry over automatically into Redis job payloads. Validate the job's tenant authority first, then fork a tenant-scoped `EntityManager` before opening any transaction:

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
