import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { EntityManager, ref } from "@mikro-orm/core";
import { CountPrecision } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import type { TestingModule } from "@nestjs/testing";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { SELECTED_WORKSPACE } from "../../src/core/constants/auth.constants.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import {
  type AuthModuleOptions,
  can,
  User,
  Workspace,
  WorkspaceApiKeyService,
  WorkspaceMember,
  WorkspaceMemberService,
  WorkspaceMemberType,
} from "../../src/index.js";
import { WorkspaceResolver } from "../../src/workspace/resolvers/workspace.resolver.js";
import { stageIdentity } from "../fixtures/auth-context.fixture.js";
import {
  AUTH_RLS_BOUNDARY_WORKSPACE_ID,
  type AuthRlsFixture,
  createAuthRlsFixture,
} from "../fixtures/auth-rls.fixture.js";

describe("Auth services and native API-key RLS boundaries", () => {
  let fixture: AuthRlsFixture;

  beforeAll(async () => {
    fixture = await createAuthRlsFixture();
  });

  afterAll(async () => {
    await fixture?.close();
  });

  it.each([
    ["workspace-member:read", WorkspaceMemberType.USER],
    ["workspace-service-account:read", WorkspaceMemberType.SERVICE_ACCOUNT],
  ] as const)(
    "filters member pages and counts by %s under RLS",
    async (permission, type) => {
      const { orm, module, moduleRef } = fixture;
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
      const authContext = module.get(AuthContextService);
      const service = module.get(WorkspaceMemberService);
      const resolver = module.get(WorkspaceResolver);
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          stageIdentity({ user, workspace, member: actor });
          authContext.refresh();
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
        { type: "test", moduleRef },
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
      const { orm } = fixture;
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
      const customOptions: AuthModuleOptions | undefined =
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
          : undefined;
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
      const runWithModule = async (activeModule: TestingModule) => {
        const authContext = activeModule.get(AuthContextService);
        const members = activeModule.get(WorkspaceMemberService);
        const service = activeModule.get(WorkspaceApiKeyService);
        const moduleEm = activeModule.get(EntityManager);
        await RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, em);
            stageIdentity({ user, workspace, member: actor });
            authContext.refresh();
            const serviceAccount = await members.addWorkspaceServiceAccount(
              workspace,
              "Deploy",
              {
                permissions,
                ...(permissions.length ? { roles: [] } : {}),
              },
            );
            const created = await service.createWorkspaceApiKey(workspace, {
              name: "Deploy",
              member: serviceAccount,
              permissions,
            });
            const owner = await admin.findOneOrFail(
              WorkspaceMember,
              created.entity.member.id,
            );
            expect(owner.type).toBe(WorkspaceMemberType.SERVICE_ACCOUNT);
            expect(owner.name).toBe("Deploy");
            expect(owner.user).toBeNull();
            expect(owner.roles).toEqual(role ? [role] : []);
            expect(owner.permissions).toEqual(permissions);
            const persistedKey = await admin.findOneOrFail(
              WorkspaceApiKey,
              created.entity.id,
            );
            expect(persistedKey.permissions).toEqual(permissions);
            stageIdentity({
              user: null,
              member: owner,
              workspace,
              apiKey: persistedKey,
            });
            authContext.refresh();
            expect(can("read", Workspace)).toBe(permissions.length === 0);
            expect(can("update", Workspace)).toBe(permissions.length > 0);
            stageIdentity({
              user,
              member: actor,
              workspace,
              apiKey: null,
            });
            authContext.refresh();
            const retainedAccount = await members.addWorkspaceServiceAccount(
              workspace,
              "Retained account",
              {
                permissions,
                ...(permissions.length ? { roles: [] } : {}),
              },
            );
            const transaction = moduleEm.transactional.bind(moduleEm);
            const txSpy = vi
              .spyOn(moduleEm, "transactional")
              .mockImplementation(
                async (callback, transactionOptions) =>
                  await transaction(async (manager) => {
                    await callback(manager);
                    throw new Error("Commit failure");
                  }, transactionOptions),
              );
            try {
              stageIdentity({
                user,
                member: actor,
                workspace,
                apiKey: null,
              });
              authContext.refresh();
              await expect(
                service.createWorkspaceApiKey(workspace, {
                  name: "Rolled back",
                  member: retainedAccount,
                  permissions,
                }),
              ).rejects.toThrow("Commit failure");
            } finally {
              txSpy.mockRestore();
            }
            expect(
              await admin.count(WorkspaceMember, {
                workspace,
                name: "Retained account",
              }),
            ).toBe(1);
            expect(
              await admin.count(WorkspaceApiKey, {
                name: "Rolled back",
                member: retainedAccount,
              }),
            ).toBe(0);
          },
          { type: "test", moduleRef: activeModule.get(ModuleRef) },
        );
      };

      try {
        if (customOptions) {
          await fixture.withModule(customOptions, runWithModule);
        } else {
          await runWithModule(fixture.module);
        }
      } finally {
        await admin.nativeDelete(Workspace, workspace.id);
        await admin.nativeDelete(User, user.id);
      }
    },
  );

  it("excludes inherited keys from restricted credential pagination and mutation under RLS", async () => {
    const { orm, module, moduleRef } = fixture;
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
    const inherited = admin.create(WorkspaceApiKey, {
      member: actor,
      name: "Full owner grants",
      key: randomUUID(),
      permissions: [],
    });
    const limited = admin.create(WorkspaceApiKey, {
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
    em.addFilter({
      name: "hideKeys",
      entity: WorkspaceApiKey,
      cond: { id: { $in: [] } },
    });
    const authContext = module.get(AuthContextService);
    const service = module.get(WorkspaceApiKeyService);
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        stageIdentity({
          user,
          member: actor,
          workspace,
          apiKey: limited,
        });
        authContext.refresh();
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
        authContext.refresh();
        const fullPage = await service.getWorkspaceApiKeyConnection(workspace, {
          first: 10,
        });
        expect(fullPage.edges.length).toBe(2);
        expect(
          (await service.getWorkspaceApiKey(limited.id, workspace))?.id,
        ).toBe(limited.id);
        const renamed = await service.updateWorkspaceApiKey(limited.id, {
          name: "Renamed",
        });
        expect(renamed.name).toBe("Renamed");
        const revoked = await service.revokeWorkspaceApiKey(limited.id);
        expect(revoked.revokedAt).toBeInstanceOf(Date);
      },
      { type: "test", moduleRef },
    );
    await admin.nativeDelete(Workspace, workspace.id);
    await admin.nativeDelete(User, user.id);
  });

  it("persists member permissions across isolated auth forks without flushing unrelated changes", async () => {
    const { orm, module, moduleRef } = fixture;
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
    const authContext = module.get(AuthContextService);
    const service = module.get(WorkspaceMemberService);

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, scoped);
        RequestContext.set(SELECTED_WORKSPACE, workspace);
        RequestContext.set(User, user);
        RequestContext.set(
          WorkspaceMember,
          Object.assign(new WorkspaceMember(), {
            workspace,
            user,
            roles: ["owner"],
          }),
        );
        authContext.refresh();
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
      },
      { type: "test", moduleRef },
    );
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
      fixture.orm.em.fork({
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
      kind: string,
      identityId: string,
    ) =>
      em.execute(
        `insert into api_key (id, kind, ${kind === "user" ? "user_id" : "member_id"}, name, key) values (?, ?, ?, ?, ?)`,
        [id, kind, identityId, "Policy probe", randomUUID()],
      );

    beforeAll(async () => {
      const admin = fixture.orm.em.fork();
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
          ? admin.create(UserApiKey, {
              user: owner,
              name: "Owner boundary fixture",
              key: randomUUID(),
            })
          : admin.create(WorkspaceApiKey, {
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
      const admin = fixture.orm.em.fork();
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
      async (kind) => {
        const table = "api_key";
        const em = fixture.orm.em.fork();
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
          kind === "user"
            ? "00000000-0000-4000-8000-000000900199"
            : "00000000-0000-4000-8000-000000900200";
        await expect(
          insertKey(
            em,
            missingOwnerKeyId,
            kind,
            "00000000-0000-4000-8000-000999999999",
          ),
        ).rejects.toThrow(/foreign key/i);
        expect(await em.count(ApiKey, missingOwnerKeyId)).toBe(0);
        const column = kind === "user" ? "user_id" : "member_id";
        const otherColumn = kind === "user" ? "member_id" : "user_id";
        for (const [owner, other] of [
          [null, null],
          [userId, userId],
          [null, userId],
        ]) {
          await expect(
            em.execute(
              `insert into api_key (id, name, key, kind, ${column}, ${otherColumn}) values (gen_random_uuid(), 'Invalid owner', ?, ?, ?, ?)`,
              [randomUUID(), kind, owner, other],
            ),
          ).rejects.toThrow(/api_key_owner_check/);
        }
      },
    );

    it("cascades member-key deletion when a member or workspace is deleted under RLS", async () => {
      const em = fixture.orm.em.fork();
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
      const removedKey = em.create(WorkspaceApiKey, {
        member: ref(WorkspaceMember, removedMember),
        name: "Removed member key",
        key: randomUUID(),
      });
      const survivingKey = em.create(WorkspaceApiKey, {
        member: ref(WorkspaceMember, survivingMember),
        name: "Surviving member key",
        key: randomUUID(),
      });
      await em.persist([removedKey, survivingKey]).flush();
      const rlsWorkspace = fixture.orm.em.fork({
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
      async (kind) => {
        const em = scoped({
          "app.auth.user.id": kind === "user" ? userId : "",
          "app.auth.workspace.id": kind === "workspace_member" ? userId : "",
        });
        const otherType = kind === "user" ? "workspace_member" : "user";
        const id =
          kind === "user"
            ? "00000000-0000-4000-8000-000000900101"
            : "00000000-0000-4000-8000-000000900102";
        try {
          await expect(insertKey(em, id, otherType, userId)).rejects.toThrow(
            /row.level security/i,
          );
          await expect(insertKey(em, id, kind, foreignId)).rejects.toThrow(
            /row.level security/i,
          );
          await insertKey(em, id, kind, userId);
          await expect(
            em.execute(
              `update api_key set ${kind === "user" ? "user_id" : "member_id"} = ? where id = ?`,
              [foreignId, id],
            ),
          ).rejects.toThrow(/row.level security/i);
          const stored = await em.findOneOrFail<ApiKey>(ApiKey, id);
          expect(
            (stored.kind === "user" ? stored.user : stored.member)?.id,
          ).toBe(userId);
          expect(
            (stored.kind === "user" ? stored.user : stored.member)?.unwrap(),
          ).toBeInstanceOf(kind === "user" ? User : WorkspaceMember);
          expect(await em.nativeDelete<ApiKey>(ApiKey, id)).toBe(1);
        } finally {
          await fixture.orm.em.fork().nativeDelete<ApiKey>(ApiKey, id);
        }
      },
    );
  });
});
