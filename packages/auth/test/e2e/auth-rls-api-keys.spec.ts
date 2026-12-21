import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { EntityManager, ref } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/pglite";
import { CountPrecision } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { UserApiKeyEntity } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { SELECTED_WORKSPACE } from "../../src/core/constants/auth.constants.js";
import {
  type AuthModuleOptions,
  can,
  User,
  Workspace,
  WorkspaceApiKeyService,
  WorkspaceMember,
  WorkspaceMemberType,
  WorkspaceService,
} from "../../src/index.js";
import { WorkspaceResolver } from "../../src/workspace/resolvers/workspace.resolver.js";
import {
  createTestApiKeyService,
  createTestAuthContext,
  stageIdentity,
} from "../fixtures/auth-context.fixture.js";
import {
  AUTH_RLS_BOUNDARY_WORKSPACE_ID,
  createAuthRlsOrm,
} from "../fixtures/auth-rls.fixture.js";
import { withAuthTestFeatures } from "../fixtures/enabled-auth-features.fixture.js";
import {
  createTestWorkspaceInvitationService,
  createTestWorkspaceMemberService,
} from "../fixtures/management-services.fixture.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

describe("Auth services and native API-key RLS boundaries", () => {
  let orm: MikroORM;
  beforeAll(async () => {
    orm = await createAuthRlsOrm();
  });
  afterAll(async () => {
    await orm?.close();
  });

  it.each([
    ["workspace-member:read", WorkspaceMemberType.USER],
    ["workspace-service-account:read", WorkspaceMemberType.SERVICE_ACCOUNT],
  ] as const)(
    "filters member pages and counts by %s under RLS",
    async (permission, type) => {
      const admin = orm.em.fork();
      const workspace = admin.create(Workspace, {
        name: "WorkspaceMember type permissions",
        slug: "member-type-permissions",
      });
      const user = admin.create(User, {
        name: "Reader",
        email: `${randomUUID()}@example.test`,
        emailVerified: true,
      });
      const actor = admin.create(WorkspaceMember, {
        workspace,
        user,
        name: "Reader",
        roles: [],
        permissions: [permission],
      });
      const serviceAccount = admin.create(WorkspaceMember, {
        workspace,
        user: null,
        name: "Service",
        roles: [],
        permissions: [],
      });
      await admin.persist([actor, serviceAccount]).flush();
      const em = orm.em.fork({
        session: {
          role: "authenticated",
          variables: {
            "app.auth.workspace.id": workspace.id,
            "app.auth.user.id": user.id,
            "app.auth.workspace_member.id": actor.id,
          },
        },
      });
      const options = withAuthTestFeatures({
        features: { workspace: { enabled: true } },
      });
      const authContext = createTestAuthContext(em, options);
      const service = createTestWorkspaceMemberService(
        em,
        options,
        authContext,
      );
      const resolver = new WorkspaceResolver(
        new WorkspaceService(
          testRepositories(em).workspace,
          testRepositories(em).workspaceMember,
          em,
          options,
          authContext,
        ),
        service,
        createTestWorkspaceInvitationService(em, options),
      );
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          stageIdentity({ user, workspace, member: actor });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
          ).refresh();
          const page = await service.getWorkspaceMemberConnectionByWorkspace(
            workspace,
            {
              first: 10,
            },
          );
          expect(page.edges.map(({ node }) => node.id)).toEqual([
            type === WorkspaceMemberType.USER ? actor.id : serviceAccount.id,
          ]);
          expect(page.edges.length).toBe(1);
          await expect(resolver.membersCount(workspace, {})).resolves.toEqual({
            count: 1,
            precision: CountPrecision.EXACT,
          });
          const forbidden =
            type === WorkspaceMemberType.USER ? serviceAccount : actor;
          expect(await service.getWorkspaceMember(forbidden.id)).toBeNull();
          const filter = { type: { $eq: forbidden.type } };
          const filtered =
            await service.getWorkspaceMemberConnectionByWorkspace(workspace, {
              first: 10,
              filter,
            });
          expect(filtered.edges).toEqual([]);
          expect(filtered.edges.length).toBe(0);
          await expect(
            resolver.membersCount(workspace, { filter }),
          ).resolves.toEqual({ count: 0, precision: CountPrecision.EXACT });
        },
        { type: "test" },
      );
      await admin.nativeDelete(Workspace, workspace.id);
      await admin.nativeDelete(User, user.id);
    },
  );

  it.each([
    { permissions: [], role: "member" },
    { permissions: ["workspace:update"], role: null },
    { permissions: [], role: "automation" },
  ])(
    "creates a service account before issuing its key with role $role and grants $permissions",
    async ({ permissions, role }) => {
      const admin = orm.em.fork();
      const user = admin.create(User, {
        name: "Key issuer",
        email: `${randomUUID()}@example.test`,
        emailVerified: true,
      });
      const workspace = admin.create(Workspace, {
        name: "Automatic service account",
        slug: "automatic-service-account",
      });
      const actor = admin.create(WorkspaceMember, {
        user,
        workspace,
        name: "Owner",
        roles: ["owner"],
      });
      await admin.persist(actor).flush();
      const options: AuthModuleOptions =
        role === "automation"
          ? {
              features: {
                workspace: {
                  enabled: true,
                  defaultRole: "automation",
                  roles: { automation: ["workspace:read"] },
                },
              },
            }
          : { features: { workspace: { enabled: true } } };
      const em = orm.em.fork({
        session: {
          role: "authenticated",
          variables: {
            "app.auth.user.id": user.id,
            "app.auth.workspace.id": workspace.id,
            "app.auth.workspace_member.id": actor.id,
          },
        },
      });
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          stageIdentity({ user, workspace, member: actor });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          const members = createTestWorkspaceMemberService(
            em,
            options,
            createTestAuthContext(em, options),
          );
          const serviceAccount = await members.addWorkspaceServiceAccount(
            workspace,
            "Deploy",
            {
              permissions,
              ...(permissions.length ? { roles: [] } : {}),
            },
          );
          const service = new WorkspaceApiKeyService(
            testRepositories(em).apiKey,
            testRepositories(em).workspaceMember,
            em,
            withAuthTestFeatures(options),
            createTestApiKeyService(em, withAuthTestFeatures(options)),
            createTestWorkspaceMemberService(
              em,
              withAuthTestFeatures(options),
              createTestAuthContext(em, withAuthTestFeatures(options)),
            ),
          );
          const created = await service.createWorkspaceApiKey(workspace, {
            name: "Deploy",
            member: serviceAccount,
            permissions,
          });
          const owner = await admin.findOneOrFail(
            WorkspaceMember,
            created.entity.owner.id,
          );
          expect(owner.type).toBe(WorkspaceMemberType.SERVICE_ACCOUNT);
          expect(owner.name).toBe("Deploy");
          expect(owner.user).toBeNull();
          expect(owner.roles).toEqual(role ? [role] : []);
          expect(owner.permissions).toEqual(permissions);
          const persistedKey = await admin.findOneOrFail(
            ApiKey,
            created.entity.id,
            { exclude: ["key"] },
          );
          expect(persistedKey.permissions).toEqual(permissions);
          stageIdentity({
            user: null,
            member: owner,
            workspace,
            apiKey: persistedKey,
          });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          expect(can("read", Workspace)).toBe(permissions.length === 0);
          expect(can("update", Workspace)).toBe(permissions.length > 0);
          stageIdentity({
            user,
            member: actor,
            workspace,
            apiKey: null,
          });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          const retainedAccount = await members.addWorkspaceServiceAccount(
            workspace,
            "Retained account",
            {
              permissions,
              ...(permissions.length ? { roles: [] } : {}),
            },
          );
          const transaction = em.transactional.bind(em);
          vi.spyOn(em, "transactional").mockImplementation(
            async (callback, transactionOptions) =>
              await transaction(async (manager) => {
                await callback(manager);
                throw new Error("Commit failure");
              }, transactionOptions),
          );
          stageIdentity({
            user,
            member: actor,
            workspace,
            apiKey: null,
          });
          createTestAuthContext(
            undefined,
            withAuthTestFeatures(options),
          ).refresh();
          await expect(
            service.createWorkspaceApiKey(workspace, {
              name: "Rolled back",
              member: retainedAccount,
              permissions,
            }),
          ).rejects.toThrow("Commit failure");
          expect(
            await admin.count(WorkspaceMember, {
              workspace,
              name: "Retained account",
            }),
          ).toBe(1);
          expect(
            await admin.count(ApiKey, {
              name: "Rolled back",
              kind: "workspace_member",
              member: retainedAccount,
            }),
          ).toBe(0);
          vi.restoreAllMocks();
        },
        { type: "test" },
      );
      await admin.nativeDelete(Workspace, workspace.id);
      await admin.nativeDelete(User, user.id);
    },
  );

  it("excludes inherited keys from restricted credential pagination and mutation under RLS", async () => {
    const admin = orm.em.fork();
    const user = admin.create(User, {
      name: "Key issuer",
      email: `${randomUUID()}@example.test`,
      emailVerified: true,
    });
    const workspace = admin.create(Workspace, {
      name: "Inherited key boundary",
      slug: "inherited-key-boundary",
    });
    const actor = admin.create(WorkspaceMember, {
      user,
      workspace,
      name: "Owner",
      roles: ["owner"],
    });
    const inherited = admin.create(WorkspaceApiKeyEntity, {
      member: actor,
      name: "Full owner grants",
      key: randomUUID(),
      permissions: [],
    });
    const limited = admin.create(WorkspaceApiKeyEntity, {
      member: actor,
      name: "Limited",
      key: randomUUID(),
      permissions: ["workspace-api-key:read", "workspace-api-key:write"],
    });
    await admin.persist([inherited, limited]).flush();
    const em = orm.em.fork({
      session: {
        role: "authenticated",
        variables: {
          "app.auth.user.id": user.id,
          "app.auth.workspace.id": workspace.id,
          "app.auth.workspace_member.id": actor.id,
        },
      },
    });
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        stageIdentity({
          user,
          member: actor,
          workspace,
          apiKey: limited,
        });
        createTestAuthContext(
          undefined,
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
        ).refresh();
        const service = new WorkspaceApiKeyService(
          testRepositories(em).apiKey,
          testRepositories(em).workspaceMember,
          em,
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
          createTestApiKeyService(
            em,
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
          ),
          createTestWorkspaceMemberService(
            em,
            withAuthTestFeatures({
              features: { workspace: { enabled: true } },
            }),
            createTestAuthContext(
              em,
              withAuthTestFeatures({
                features: { workspace: { enabled: true } },
              }),
            ),
          ),
        );
        const page = await service.getWorkspaceApiKeyConnection(workspace, {
          first: 10,
        });
        expect(page.edges.map(({ node }) => node.id)).toEqual([limited.id]);
        expect(page.edges.length).toBe(1);
        expect(
          await service.getWorkspaceApiKey(inherited.id, workspace),
        ).toBeNull();
        await expect(
          service.updateWorkspaceApiKey(inherited.id, {
            permissions: ["workspace-api-key:read"],
          }),
        ).rejects.toThrow("Unrestricted API keys");
        await expect(
          service.revokeWorkspaceApiKey(inherited.id),
        ).rejects.toThrow("Unrestricted API keys");
        stageIdentity({ apiKey: inherited });
        createTestAuthContext(
          undefined,
          withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
        ).refresh();
        const fullPage = await service.getWorkspaceApiKeyConnection(workspace, {
          first: 10,
        });
        expect(fullPage.edges.length).toBe(2);
      },
      { type: "test" },
    );
    await admin.nativeDelete(Workspace, workspace.id);
    await admin.nativeDelete(User, user.id);
  });

  it("persists member permissions across isolated auth forks without flushing unrelated changes", async () => {
    const admin = orm.em.fork();
    const workspace = await admin.findOneOrFail(
      Workspace,
      AUTH_RLS_BOUNDARY_WORKSPACE_ID,
    );
    const originalName = workspace.name;
    const user = admin.create(User, {
      name: "Permission target",
      email: "permission-target@example.test",
      emailVerified: true,
    });
    const member = admin.create(WorkspaceMember, {
      workspace,
      user,
      name: "WorkspaceMember profile",
    });
    await admin.persist(member).flush();
    const session = {
      role: "authenticated",
      variables: {
        "app.auth.workspace.id": workspace.id,
        "app.auth.user.id": "",
        "app.auth.workspace_member.id": member.id,
      },
    };
    const scoped = orm.em.fork({ session });
    const service = createTestWorkspaceMemberService(
      scoped,
      { features: { workspace: { enabled: true } } },
      createTestAuthContext(scoped, {
        features: { workspace: { enabled: true } },
      }),
    );
    const context = new RequestContext({ type: "test" });
    context.set(EntityManager, scoped);
    context.set(SELECTED_WORKSPACE, workspace);
    context.set(User, user);
    context.set(
      WorkspaceMember,
      Object.assign(new WorkspaceMember(), {
        workspace,
        user,
        roles: ["owner"],
      }),
    );

    await RequestContext.run(async () => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
      ).refresh();
      const pendingWorkspace = await scoped.findOneOrFail(
        Workspace,
        workspace.id,
      );
      pendingWorkspace.name = "Unrelated pending change";
      for (const permissions of [
        ["workspace:update"],
        ["workspace-member:write"],
        [],
      ]) {
        const detached = await service.getWorkspaceMember(member.id);
        assert(detached);
        const updated = await service.setWorkspaceMemberPermissions(
          detached,
          permissions,
        );
        expect(updated.permissions).toEqual(permissions);
        const persisted = await orm.em
          .fork()
          .findOneOrFail(WorkspaceMember, member.id);
        expect(persisted.permissions).toEqual(permissions);
      }
      expect(RequestContext.get(EntityManager)).toBe(scoped);
      expect(scoped.getSessionContext()).toEqual(session);
    }, context);
    expect(
      (await orm.em.fork().findOneOrFail(Workspace, workspace.id)).name,
    ).toBe(originalName);
  });

  describe("API-key owner policy boundaries", () => {
    const userId = "00000000-0000-4000-8000-000000900001";
    const foreignId = "00000000-0000-4000-8000-000000900002";
    const probeRole = "api_key_rls_probe";
    const anonymousProbeRole = "api_key_anonymous_rls_probe";
    let keys: ApiKey[];

    const scoped = (variables?: Record<string, string>, role = probeRole) =>
      orm.em.fork({
        session: {
          role,
          variables: {
            ...(variables?.["app.auth.workspace.id"]
              ? {
                  "app.auth.workspace_member.id":
                    variables["app.auth.workspace.id"],
                }
              : {}),
            ...variables,
          },
        },
      });

    const insertKey = (
      em: ReturnType<typeof scoped>,
      id: string,
      ownerType: string,
      ownerId: string,
    ) =>
      em.execute(
        `insert into api_key (id, kind, ${ownerType === "user" ? "user_id" : "member_id"}, name, key) values (?, ?, ?, ?, ?)`,
        [id, ownerType, ownerId, "Policy probe", randomUUID()],
      );

    beforeAll(async () => {
      const admin = orm.em.fork();
      const user = admin.create(User, {
        id: userId,
        name: "API-key owner",
        email: "api-key-owner@example.test",
        emailVerified: true,
        permissions: [],
        roles: ["user"],
      });
      const foreignUser = admin.create(User, {
        id: foreignId,
        name: "Other API-key owner",
        email: "other-api-key-owner@example.test",
        emailVerified: true,
        permissions: [],
        roles: ["user"],
      });
      // The IDs intentionally collide across the two owner types.
      const workspace = admin.create(Workspace, {
        id: userId,
        name: "Key owner",
        slug: "key-owner",
      });
      const foreignWorkspace = admin.create(Workspace, {
        id: foreignId,
        name: "Other key owner",
        slug: "other-key-owner",
      });
      keys = [user, workspace, foreignUser, foreignWorkspace].map((owner) =>
        owner instanceof User
          ? admin.create(UserApiKeyEntity, {
              user: owner,
              name: "Owner boundary fixture",
              key: randomUUID(),
            })
          : admin.create(WorkspaceApiKeyEntity, {
              member: ref(
                WorkspaceMember,
                admin.create(WorkspaceMember, {
                  id: owner.id,
                  workspace: owner,
                  user: null,
                  name: "Service account",
                }),
              ),
              name: "Owner boundary fixture",
              key: randomUUID(),
            }),
      );
      await admin.persist(keys).flush();

      // Grant only dedicated test roles table access to exercise RLS itself.
      // Production authenticated/anonymous table privileges stay unchanged.
      await admin.execute(`create role ${probeRole} nologin inherit`);
      await admin.execute(`create role ${anonymousProbeRole} nologin inherit`);
      await admin.execute(`grant authenticated to ${probeRole}`);
      await admin.execute(`grant anonymous to ${anonymousProbeRole}`);
      await admin.execute(
        `grant ${probeRole}, ${anonymousProbeRole} to current_user`,
      );
      await admin.execute(
        `grant select, insert, update, delete on api_key to ${probeRole}, ${anonymousProbeRole}`,
      );
    });

    afterAll(async () => {
      const admin = orm.em.fork();
      await admin.execute(
        `revoke all on api_key from ${probeRole}, ${anonymousProbeRole}`,
      );
      await admin.execute(`drop role ${probeRole}, ${anonymousProbeRole}`);
      await admin.nativeDelete(ApiKey, { id: keys.map((key) => key.id) });
      await admin.nativeDelete(ApiKey, {
        id: keys.map((key) => key.id),
      });
      await admin.nativeDelete(User, { id: [userId, foreignId] });
      await admin.nativeDelete(Workspace, { id: [userId, foreignId] });
    });

    it.each(["user", "workspace_member"])(
      "combines %s-key RLS with required ownership columns and cascading owner foreign keys",
      async (ownerType) => {
        const table = "api_key";
        const em = orm.em.fork();
        expect(
          await em.execute(
            "select relrowsecurity from pg_class where oid = ?::regclass",
            [table],
          ),
        ).toEqual([{ relrowsecurity: true }]);
        for (const role of ["anonymous", "authenticated"]) {
          for (const privilege of ["select", "insert", "update", "delete"]) {
            expect(
              await em.execute(
                "select has_table_privilege(?, ?, ?) as allowed",
                [role, table, privilege],
              ),
            ).toEqual([{ allowed: true }]);
          }
        }
        await expect(
          em.execute(
            `insert into ${table} (id, name, key) values (gen_random_uuid(), ?, ?)`,
            ["No owner", randomUUID()],
          ),
        ).rejects.toThrow(/not-null constraint/i);
        const missingOwnerKeyId =
          ownerType === "user"
            ? "00000000-0000-4000-8000-000000900199"
            : "00000000-0000-4000-8000-000000900200";
        await expect(
          insertKey(
            em,
            missingOwnerKeyId,
            ownerType,
            "00000000-0000-4000-8000-000999999999",
          ),
        ).rejects.toThrow(/foreign key/i);
        expect(await em.count(ApiKey, missingOwnerKeyId)).toBe(0);
        const column = ownerType === "user" ? "user_id" : "member_id";
        const otherColumn = ownerType === "user" ? "member_id" : "user_id";
        for (const [owner, other] of [
          [null, null],
          [userId, userId],
          [null, userId],
        ]) {
          await expect(
            em.execute(
              `insert into api_key (id, name, key, kind, ${column}, ${otherColumn}) values (gen_random_uuid(), 'Invalid owner', ?, ?, ?, ?)`,
              [randomUUID(), ownerType, owner, other],
            ),
          ).rejects.toThrow(/api_key_owner_check/);
        }
      },
    );

    it("cascades member-key deletion when a member or workspace is deleted under RLS", async () => {
      const em = orm.em.fork();
      const workspace = em.create(Workspace, {
        name: "Cascade workspace",
        slug: "cascade-workspace",
      });
      const removedMember = em.create(WorkspaceMember, {
        workspace,
        name: "Removed member",
        user: null,
      });
      const survivingMember = em.create(WorkspaceMember, {
        workspace,
        name: "Surviving member",
        user: null,
      });
      const removedKey = em.create(WorkspaceApiKeyEntity, {
        member: ref(WorkspaceMember, removedMember),
        name: "Removed member key",
        key: randomUUID(),
      });
      const survivingKey = em.create(WorkspaceApiKeyEntity, {
        member: ref(WorkspaceMember, survivingMember),
        name: "Surviving member key",
        key: randomUUID(),
      });
      await em.persist([removedKey, survivingKey]).flush();
      const rlsWorkspace = orm.em.fork({
        session: {
          role: "authenticated",
          variables: {
            "app.auth.user.id": userId,
            "app.auth.workspace.id": workspace.id,
            "app.auth.workspace_member.id": "",
          },
        },
      });
      expect(
        await rlsWorkspace.nativeDelete(WorkspaceMember, removedMember.id),
      ).toBe(1);
      expect(await em.count(ApiKey, removedKey.id)).toBe(0);
      expect(await em.count(ApiKey, survivingKey.id)).toBe(1);
      expect(await rlsWorkspace.nativeDelete(Workspace, workspace.id)).toBe(1);
      expect(await em.count(ApiKey, survivingKey.id)).toBe(0);
    });

    it.each([
      { name: "user only", user: userId, workspace: "", visible: [0] },
      { name: "workspace only", user: "", workspace: userId, visible: [1] },
      {
        name: "distinct user and workspace",
        user: foreignId,
        workspace: userId,
        visible: [1, 2],
      },
      { name: "empty identity", user: "", workspace: "", visible: [] },
    ])(
      "restricts all operations by owner type and ID: $name",
      async (identity) => {
        const em = scoped({
          "app.auth.user.id": identity.user,
          "app.auth.workspace.id": identity.workspace,
        });
        const visibleIds = identity.visible
          .map((index) => keys[index].id)
          .sort();
        expect(
          [...(await em.find(ApiKey, {}))].map((key) => key.id).sort(),
        ).toEqual(visibleIds);
        for (const key of keys) {
          expect(
            await em.nativeUpdate<ApiKey>(ApiKey, key.id, {
              name: identity.name,
            }),
          ).toBe(visibleIds.includes(key.id) ? 1 : 0);
          if (!visibleIds.includes(key.id)) {
            expect(await em.nativeDelete<ApiKey>(ApiKey, key.id)).toBe(0);
          }
        }
      },
    );

    it("denies missing identity and anonymous access even with table privileges", async () => {
      expect(await scoped().find(ApiKey, {})).toEqual([]);
      expect(await scoped().find(ApiKey, {})).toEqual([]);
      const anonymous = scoped(
        { "app.auth.user.id": userId, "app.auth.workspace.id": userId },
        anonymousProbeRole,
      );
      expect(await anonymous.find(ApiKey, {})).toEqual([]);
      expect(await anonymous.find(ApiKey, {})).toEqual([]);
      expect(
        await anonymous.nativeUpdate(ApiKey, keys[0].id, {
          name: "Denied",
        }),
      ).toBe(0);
      expect(await anonymous.nativeDelete(ApiKey, keys[0].id)).toBe(0);
      await expect(
        insertKey(
          anonymous,
          "00000000-0000-4000-8000-000000900100",
          "user",
          userId,
        ),
      ).rejects.toThrow(/row.level security/i);
    });

    it.each(["user", "workspace_member"] as const)(
      "checks the required owner on insert and update for %s keys",
      async (ownerType) => {
        const em = scoped({
          "app.auth.user.id": ownerType === "user" ? userId : "",
          "app.auth.workspace.id":
            ownerType === "workspace_member" ? userId : "",
        });
        const otherType = ownerType === "user" ? "workspace_member" : "user";
        const id =
          ownerType === "user"
            ? "00000000-0000-4000-8000-000000900101"
            : "00000000-0000-4000-8000-000000900102";
        try {
          await expect(insertKey(em, id, otherType, userId)).rejects.toThrow(
            /row.level security/i,
          );
          await expect(insertKey(em, id, ownerType, foreignId)).rejects.toThrow(
            /row.level security/i,
          );
          await insertKey(em, id, ownerType, userId);
          await expect(
            em.execute(
              `update api_key set ${ownerType === "user" ? "user_id" : "member_id"} = ? where id = ?`,
              [foreignId, id],
            ),
          ).rejects.toThrow(/row.level security/i);
          const stored = await em.findOneOrFail<ApiKey>(ApiKey, id);
          expect(
            (stored.ownerType === "user" ? stored.user : stored.member)?.id,
          ).toBe(userId);
          expect(
            (stored.ownerType === "user"
              ? stored.user
              : stored.member
            )?.unwrap(),
          ).toBeInstanceOf(ownerType === "user" ? User : WorkspaceMember);
          expect(await em.nativeDelete<ApiKey>(ApiKey, id)).toBe(1);
        } finally {
          await orm.em.fork().nativeDelete<ApiKey>(ApiKey, id);
        }
      },
    );
  });
});
