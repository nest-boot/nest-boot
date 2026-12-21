import assert from "node:assert/strict";

import { EntityManager, wrap } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { type BaseEntity } from "@nest-boot/database";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";

import { SystemAccountConnection } from "../../src/admin/dtos/system-account.connection.js";
import { SystemAccountService } from "../../src/admin/services/system-account.service.js";
import { SystemApiKeyConnection } from "../../src/api-key/dtos/system-api-key.connection.js";
import { UserApiKeyConnection } from "../../src/api-key/dtos/user-api-key.connection.js";
import { WorkspaceApiKeyConnection } from "../../src/api-key/dtos/workspace-api-key.connection.js";
import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { SystemApiKeyEntity } from "../../src/api-key/entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { ApiKeyService } from "../../src/api-key/services/api-key.service.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import { UserApiKeyService } from "../../src/api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "../../src/api-key/services/workspace-api-key.service.js";
import { mikroOrmAdapter } from "../../src/core/adapters/utils/mikro-orm-adapter.util.js";
import { UserConnection } from "../../src/core/dtos/user.connection.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import { entities, workspaceEntities } from "../../src/index.js";
import { WorkspaceConnection } from "../../src/workspace/dtos/workspace.connection.js";
import { WorkspaceMemberConnection } from "../../src/workspace/dtos/workspace-member.connection.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { withAuthTestFeatures } from "../fixtures/enabled-auth-features.fixture.js";
import { createTestWorkspaceMemberService } from "../fixtures/management-services.fixture.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

const cases = [
  ["user", User, UserConnection],
  ["workspace", Workspace, WorkspaceConnection],
  ["member", WorkspaceMember, WorkspaceMemberConnection],
  ["system account", SystemAccount, SystemAccountConnection],
  ["user key", ApiKey, UserApiKeyConnection],
  ["workspace key", ApiKey, WorkspaceApiKeyConnection],
  ["system key", ApiKey, SystemApiKeyConnection],
] as const;

describe("Auth name search through real connection queries", () => {
  let orm: MikroORM;

  beforeAll(async () => {
    orm = await MikroORM.init({
      dbName: "memory://",
      metadataCache: { enabled: false },
      entities: [...entities, ...workspaceEntities],
      context: () =>
        RequestContext.isActive()
          ? RequestContext.get(EntityManager)
          : undefined,
    });
    for (const role of ["anonymous", "authenticated"]) {
      await orm.em.execute(`create role ${role} nologin noinherit`);
    }
    await orm.schema.create();
  });

  afterAll(async () => {
    await orm?.close();
  });

  it.each(cases)(
    "searches and refreshes the %s name while preserving native filters",
    async (label, entity, connection) => {
      const em = orm.em.fork();
      const name = "你好世界 Deployment";
      const user = em.create(User, {
        name,
        email: `${crypto.randomUUID()}@example.test`,
        emailVerified: true,
      });
      const workspace = em.create(Workspace, {
        name,
        slug: `deployment-${crypto.randomUUID().slice(0, 8)}`,
      });
      const member = em.create(WorkspaceMember, {
        name,
        workspace,
        user,
        email: `contact-${crypto.randomUUID()}@example.test`,
      });
      const account = em.create(SystemAccount, { name });
      const data = { name, key: crypto.randomUUID() };
      const key =
        label === "workspace key"
          ? em.create(WorkspaceApiKeyEntity, { ...data, member })
          : label === "system key"
            ? em.create(SystemApiKeyEntity, { ...data, systemAccount: account })
            : em.create(UserApiKeyEntity, { ...data, user });
      await em.persist([user, workspace, member, account, key]).flush();
      const record = [user, workspace, member, account, key].find(
        (row) => row instanceof entity,
      );
      assert(record);
      const manager = new ConnectionManager(em);
      const find = (query: string, id = record.id) =>
        manager.find<BaseEntity>(
          connection,
          { first: 10, query },
          { where: { id } },
        );

      for (const query of ["deployment", "世界", "name:Deployment"]) {
        const result = await find(query);
        expect(result.edges.map(({ node }) => node.id)).toEqual([record.id]);
        expect(result.edges.length).toBe(1);
      }
      expect(
        (await find("Deployment", "00000000-0000-4000-8000-000000000000"))
          .edges,
      ).toEqual([]);
      expect(wrap(record).toObject()).not.toHaveProperty("searchableName");

      if (record instanceof User || record instanceof WorkspaceMember) {
        assert(record.email);
        expect((await find(`email:"${record.email}"`)).edges.length).toBe(1);
        expect(
          (await find(`email:${record.email.slice(0, 5)}*`)).edges.length,
        ).toBe(1);
        expect((await find("name:你*")).edges.length).toBe(1);
      }

      record.name = "上海 Release";
      await em.flush();
      em.clear();
      expect((await find("Deployment")).edges).toEqual([]);
      expect((await find("世界")).edges).toEqual([]);
      expect((await find("release")).edges.length).toBe(1);
      expect((await find("上海")).edges.length).toBe(1);

      const indexes = await em.execute<{ indexdef: string }[]>(
        "select indexdef from pg_indexes where tablename = ?",
        [orm.getMetadata().get<BaseEntity>(entity).tableName],
      );
      expect(
        indexes.some(({ indexdef }) =>
          indexdef.includes("USING gin (searchable_name)"),
        ),
      ).toBe(true);
    },
  );

  it("applies workspace RLS to matching names and connection counts", async () => {
    const em = orm.em.fork();
    const workspace = em.create(Workspace, {
      name: "Allowed",
      slug: "allowed",
    });
    const other = em.create(Workspace, { name: "Other", slug: "other" });
    const member = em.create(WorkspaceMember, {
      name: "Shared Deployment",
      user: null,
      workspace,
    });
    const hidden = em.create(WorkspaceMember, {
      name: "Shared Deployment",
      user: null,
      workspace: other,
    });
    await em.persist([workspace, other, member, hidden]).flush();
    await em.execute("grant select on workspace_member to authenticated");
    const scoped = em.fork({
      session: {
        role: "authenticated",
        variables: { "app.auth.workspace.id": workspace.id },
      },
    });
    const manager = new ConnectionManager(scoped);
    const args = { query: "deployment" };
    const result = await manager.find(WorkspaceMemberConnection, {
      ...args,
      first: 10,
    });
    expect(result.edges.map(({ node }) => node.id)).toEqual([member.id]);
    await expect(
      manager.count(WorkspaceMemberConnection, args),
    ).resolves.toEqual({
      count: 1,
      precision: "EXACT",
    });
  });

  it.each(["user", "workspace", "system"] as const)(
    "refreshes tokens through the %s key service without authorizing derived fields",
    async (scope) => {
      const em = orm.em.fork();
      const user = em.create(User, {
        name: "Administrator",
        email: `${crypto.randomUUID()}@example.test`,
        emailVerified: true,
        roles: ["admin"],
      });
      const workspace = em.create(Workspace, {
        name: "Service search",
        slug: `service-search-${crypto.randomUUID().slice(0, 8)}`,
      });
      const member = em.create(WorkspaceMember, {
        name: "Owner",
        user,
        workspace,
        roles: ["owner"],
      });
      await em.persist([user, workspace, member]).flush();
      await em.execute("grant authenticated, anonymous to current_user");
      await em.execute(
        "grant usage on schema public to authenticated, anonymous",
      );
      await em.execute(
        "grant select, insert, update, delete on all tables in schema public to authenticated, anonymous",
      );
      await RequestContext.run(
        async () => {
          const em = orm.em.fork();
          RequestContext.set(EntityManager, em);
          const options = withAuthTestFeatures({
            features: { workspace: { enabled: true } },
            buildAbility: ({ builder: { cannot } }) => {
              for (const subject of [
                "UserApiKey",
                "WorkspaceApiKey",
                "SystemApiKey",
              ]) {
                cannot("write", subject, ["searchableName"]);
              }
            },
          });
          const context = new AuthContextService(
            testRepositories(orm.em).workspace,
            testRepositories(orm.em).session,
            testRepositories(orm.em).user,
            testRepositories(orm.em).workspaceMember,
            orm.em,
            options,
          );
          context.initialize({
            user,
            selectedWorkspace: workspace,
            member,
            session: Object.assign(new Session(), { user }),
          });
          const persistence = new ApiKeyService(
            testRepositories(orm.em).apiKey,
            orm.em,
            context,
          );
          const personal = new UserApiKeyService(
            testRepositories(orm.em).apiKey,
            orm.em,
            options,
            persistence,
          );
          const shared = new WorkspaceApiKeyService(
            testRepositories(orm.em).apiKey,
            testRepositories(orm.em).workspaceMember,
            orm.em,
            options,
            persistence,
            createTestWorkspaceMemberService(orm.em, options, context),
          );
          const system = new SystemApiKeyService(
            testRepositories(orm.em).apiKey,
            testRepositories(orm.em).systemAccount,
            orm.em,
            options,
            persistence,
            new SystemAccountService(
              testRepositories(orm.em).systemAccount,
              orm.em,
              options,
            ),
          );
          const tag = crypto.randomUUID();
          const input = { name: `你好世界 Deployment ${tag}`, permissions: [] };
          const created =
            scope === "user"
              ? await personal.createUserApiKey(user, input)
              : scope === "workspace"
                ? await shared.createWorkspaceApiKey(workspace, {
                    ...input,
                    member: member.id,
                  })
                : await system.createSystemApiKey(input);
          const find = (query: string) =>
            scope === "user"
              ? personal.getUserApiKeyConnection(user, {
                  first: 10,
                  query,
                  filter: { name: { $eq: rename } },
                })
              : scope === "workspace"
                ? shared.getWorkspaceApiKeyConnection(workspace, {
                    first: 10,
                    query,
                    filter: { name: { $eq: rename } },
                  })
                : system.getSystemApiKeyConnection(undefined, {
                    first: 10,
                    query,
                    filter: { name: { $eq: rename } },
                  });
          const rename = `上海 Release ${tag}`;
          const update = { name: rename };
          if (scope === "user") {
            await personal.updateUserApiKey(created.entity.id, update);
          } else if (scope === "workspace") {
            await shared.updateWorkspaceApiKey(created.entity.id, update);
          } else {
            await system.updateSystemApiKey(created.entity.id, update);
          }
          expect((await find("Deployment")).edges).toEqual([]);
          const result = await find("Release");
          expect(result.edges.map(({ node }) => node.id)).toEqual([
            created.entity.id,
          ]);
          const expiration = { expiresAt: new Date(Date.now() + 60_000) };
          if (scope === "user") {
            await personal.updateUserApiKey(created.entity.id, expiration);
          } else if (scope === "workspace") {
            await shared.updateWorkspaceApiKey(created.entity.id, expiration);
          } else {
            await system.updateSystemApiKey(created.entity.id, expiration);
          }
          expect((await find("Release")).edges.length).toBe(1);
        },
        { type: "test" },
      );
    },
  );

  it("refreshes matching users through the Better Auth bulk-update path", async () => {
    const em = orm.em.fork();
    const user = em.create(User, {
      name: "你好世界 Deployment",
      email: `${crypto.randomUUID()}@example.test`,
      emailVerified: true,
    });
    const other = em.create(User, {
      name: user.name,
      email: `${crypto.randomUUID()}@example.test`,
      emailVerified: true,
    });
    await em.persist([user, other]).flush();
    const adapter = mikroOrmAdapter({ orm })({});
    expect(
      await adapter.updateMany({
        model: "user",
        where: [{ field: "id", operator: "eq", value: user.id }],
        update: { name: "上海 Release" },
      }),
    ).toBe(1);
    const manager = new ConnectionManager(em);
    const find = (id: string, query: string) =>
      manager.find(UserConnection, { first: 10, query }, { where: { id } });
    expect((await find(user.id, "Deployment")).edges).toEqual([]);
    expect((await find(user.id, "上海 Release")).edges.length).toBe(1);
    expect((await find(other.id, "Deployment")).edges.length).toBe(1);
  });
});
