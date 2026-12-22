import { randomUUID } from "node:crypto";

import { EntityManager } from "@mikro-orm/core";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import type { Request } from "express";

import { AdminUserService } from "../../src/admin/services/admin-user.service.js";
import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { UserApiKey } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../../src/api-key/services/api-key-authentication.service.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import {
  Account,
  AuthMiddleware,
  type AuthModuleOptions,
  Session,
  SessionService,
  User,
  UserService,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceMemberType,
} from "../../src/index.js";
import {
  AUTH_RLS_BOUNDARY_WORKSPACE_ID,
  type AuthRlsFixture,
  createAuthRlsFixture,
} from "../fixtures/auth-rls.fixture.js";

describe("Auth services and native RLS user boundaries", () => {
  let fixture: AuthRlsFixture;

  beforeAll(async () => {
    fixture = await createAuthRlsFixture();
  });

  afterAll(async () => {
    await fixture?.close();
  });

  it("isolates managed entities across identity changes and preserves unrelated session variables", async () => {
    const { orm, module, moduleRef } = fixture;
    const admin = orm.em.fork();
    const user = admin.create(User, {
      name: "Scope",
      email: `${randomUUID()}@example.test`,
      emailVerified: true,
      roles: ["user"],
      permissions: [],
    });
    const session = admin.create(Session, {
      user,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    await admin.persist([user, session]).flush();
    const auth = module.get(AuthContextService);
    await RequestContext.run(
      async (ctx) => {
        const initial = orm.em.fork({
          useContext: true,
          session: { role: "anonymous", variables: { "app.locale": "en" } },
        });
        ctx.set(EntityManager, initial);
        auth.initialize({ user, session });
        const active = orm.em.getContext();
        expect(active).not.toBe(initial);
        const managed = await orm.em.findOneOrFail(Session, session.id);
        auth.update({ user });
        expect(orm.em.getContext()).toBe(active);
        expect(await orm.em.findOne(Session, session.id)).toBe(managed);
        auth.clear();
        expect(orm.em.getContext()).not.toBe(active);
        expect(orm.em.getSessionContext()?.variables?.["app.locale"]).toBe(
          "en",
        );
        await expect(orm.em.findOne(Session, session.id)).resolves.toBeNull();
      },
      { type: "test", moduleRef },
    );
  });

  it("clears managed references on a standalone manager when authorization changes", async () => {
    const em = fixture.orm.em.fork();
    const workspace = await em.findOneOrFail(
      Workspace,
      AUTH_RLS_BOUNDARY_WORKSPACE_ID,
    );
    await fixture.withModule(
      {},
      async (standaloneModule) => {
        const authContext = standaloneModule.get(AuthContextService);
        await RequestContext.run(
          () => {
            authContext.initialize({ user: null });
            expect(em.getSessionContext()?.role).toBe("anonymous");
            expect(em.getReference(Workspace, workspace.id)).not.toBe(
              workspace,
            );
          },
          { type: "test" },
        );
      },
      {
        customize: (builder) =>
          builder.overrideProvider(EntityManager).useValue(em),
      },
    );
  });

  it("enforces management writes and atomically cascades only an RLS-authorized user deletion", async () => {
    const { orm } = fixture;
    const admin = orm.em.fork();
    const [administrator, target, other] = ["admin", "target", "other"].map(
      (name) =>
        admin.create(User, {
          name,
          email: `${randomUUID()}@example.test`,
          emailVerified: true,
          roles: name === "admin" ? ["admin"] : ["user"],
          permissions: [],
        }),
    );
    await admin.persist([administrator, target, other]).flush();
    const workspace = admin.create(Workspace, {
      name: "Deletion fixture",
      slug: "deletion-fixture",
    });
    const member = admin.create(WorkspaceMember, {
      workspace,
      user: target,
      roles: ["owner"],
      name: "WorkspaceMember profile",
    });
    const otherMember = admin.create(WorkspaceMember, {
      workspace,
      user: other,
      roles: ["member"],
      name: "Other member profile",
    });
    const serviceAccountMember = admin.create(WorkspaceMember, {
      workspace,
      user: null,
      roles: ["member"],
      name: "Service account profile",
    });
    const invitation = admin.create(WorkspaceInvitation, {
      workspace,
      inviter: target,
      email: "cascade@example.test",
      expiresAt: new Date(Date.now() + 60000),
    });
    const account = admin.create(Account, {
      user: target,
      accountId: target.id,
      providerId: "credential",
      password: "fixture",
    });
    const session = admin.create(Session, {
      user: target,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    const impersonation = admin.create(Session, {
      user: other,
      impersonatedBy: target,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    const unrelatedSession = admin.create(Session, {
      user: other,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    const memberKey = admin.create(WorkspaceApiKey, {
      member,
      createdByWorkspaceMember: member,
      name: "Workspace key",
      key: randomUUID(),
    });
    const otherMemberKey = admin.create(WorkspaceApiKey, {
      member: otherMember,
      createdByWorkspaceMember: otherMember,
      name: "Other member key",
      key: randomUUID(),
    });
    const serviceAccountKey = admin.create(WorkspaceApiKey, {
      member: serviceAccountMember,
      createdByWorkspaceMember: member,
      name: "Service account key",
      key: randomUUID(),
    });
    const key = admin.create(UserApiKey, {
      user: target,
      createdByUser: target,
      name: "Personal",
      key: randomUUID(),
    });
    const otherKey = admin.create(UserApiKey, {
      user: other,
      name: "Unrelated",
      key: randomUUID(),
    });
    await admin
      .persist([
        workspace,
        member,
        otherMember,
        serviceAccountMember,
        invitation,
        account,
        session,
        impersonation,
        unrelatedSession,
        memberKey,
        otherMemberKey,
        serviceAccountKey,
        key,
        otherKey,
      ])
      .flush();
    const scoped = (id: string) =>
      orm.em.fork({
        session: {
          role: "authenticated",
          variables: {
            "app.auth.user.id": id,
            "app.auth.workspace.id": "",
          },
        },
      });
    try {
      // Database policy does not interpret application permission names.
      expect(
        await scoped(target.id).nativeUpdate(User, other.id, {
          name: "Service-authorized write",
        }),
      ).toBe(1);
      expect(
        await scoped(administrator.id).nativeUpdate(User, target.id, {
          name: "Managed",
        }),
      ).toBe(1);
      expect(
        await scoped(target.id).nativeUpdate(ApiKey, key.id, {
          name: "Scoped key",
        }),
      ).toBe(1);
      expect(
        await scoped(target.id).nativeUpdate(ApiKey, otherKey.id, {
          name: "Denied",
        }),
      ).toBe(0);
      expect(await scoped(target.id).nativeDelete(ApiKey, otherKey.id)).toBe(0);
      await expect(
        scoped(target.id).execute(
          "update api_key set user_id = ? where id = ?",
          [other.id, key.id],
        ),
      ).rejects.toThrow(/row.level security/i);
      expect(
        await scoped(target.id).nativeUpdate(ApiKey, key.id, {
          key: "replacement",
        }),
      ).toBe(1);
      expect(
        await admin.execute(
          "select proname from pg_proc where proname in ('can_read_users', 'delete_auth_user_dependants')",
        ),
      ).toEqual([]);
      await expect(
        scoped(administrator.id).transactional(async (em) => {
          expect(await em.nativeDelete(User, target.id)).toBe(1);
          expect(await em.count(ApiKey, key.id)).toBe(0);
          expect(await em.count(ApiKey, memberKey.id)).toBe(0);
          throw new Error("Rollback cascade");
        }),
      ).rejects.toThrow("Rollback cascade");
      expect(await admin.count(User, target.id)).toBe(1);
      expect(await admin.count(ApiKey, key.id)).toBe(1);
      expect(await admin.count(ApiKey, memberKey.id)).toBe(1);
      expect(await admin.count(Session, impersonation.id)).toBe(1);
      expect(await scoped(administrator.id).nativeDelete(User, target.id)).toBe(
        1,
      );
      for (const [entity, id] of [
        [User, target.id],
        [Account, account.id],
        [Session, session.id],
        [Session, impersonation.id],
        [WorkspaceMember, member.id],
        [WorkspaceInvitation, invitation.id],
        [ApiKey, key.id],
        [ApiKey, memberKey.id],
      ] as const) {
        expect(
          await admin.count<{
            id: string;
          }>(entity, { id }),
        ).toBe(0);
      }
      expect(await admin.count(ApiKey, otherKey.id)).toBe(1);
      expect(await admin.count(ApiKey, otherMemberKey.id)).toBe(1);
      expect(await admin.count(ApiKey, serviceAccountKey.id)).toBe(1);
      expect(
        (
          await admin.findOneOrFail(ApiKey, serviceAccountKey.id, {
            refresh: true,
          })
        ).createdBy,
      ).toBeNull();
      expect(await admin.count(Session, unrelatedSession.id)).toBe(1);
      const retainedWorkspace = await admin.findOneOrFail(
        Workspace,
        workspace.id,
        { refresh: true },
      );
      expect(retainedWorkspace.name).toBe("Deletion fixture");
      expect(await admin.count(WorkspaceMember, { workspace })).toBe(2);
    } finally {
      await admin.nativeDelete(WorkspaceMember, {
        id: [member.id, otherMember.id, serviceAccountMember.id],
      });
      await admin.nativeDelete(User, {
        id: [administrator.id, target.id, other.id],
      });
      await admin.nativeDelete(Workspace, workspace.id);
    }
  });

  it("stages identities without passing application permissions to the database", async () => {
    const { orm, module, moduleRef } = fixture;
    const admin = orm.em.fork();
    const user = admin.create(User, {
      name: "Context fixture",
      email: `${randomUUID()}@example.test`,
      emailVerified: true,
      roles: ["user"],
      permissions: ["admin.user:read"],
    });
    const workspace = admin.create(Workspace, {
      name: "Context workspace",
      slug: "context-workspace",
    });
    const member = admin.create(WorkspaceMember, {
      user,
      workspace,
      name: "Context member",
      roles: ["member"],
      permissions: ["workspace:update"],
    });
    await admin.persist([user, workspace, member]).flush();
    const middleware = module.get(AuthMiddleware);
    const sessionService = module.get(SessionService);
    const apiKeyAuth = module.get(ApiKeyAuthenticationService);

    const readContext = async (authenticated: boolean) => {
      const initialEm = orm.em.fork({ session: { role: "anonymous" } });
      const sessionSpy = vi
        .spyOn(sessionService, "getCurrentAuthenticatedSession")
        .mockResolvedValue(
          authenticated ? { user, session: new Session() } : null,
        );
      const keySpy = vi.spyOn(apiKeyAuth, "validate");
      try {
        const request = {
          headers: { "x-workspace": workspace.id },
        } as unknown as Request;
        return await RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, initialEm);
            RequestContext.set(REQUEST, request);
            const next = vi.fn();
            await middleware.use(request, {} as never, next);
            expect(next).toHaveBeenCalledExactlyOnceWith();
            const [values] = await orm.em.execute(`select
              current_setting('app.auth.user.id', true) as user_id,
              current_setting('app.auth.workspace.id', true) as workspace_id,
              current_setting('app.selected.workspace.id', true) as selected_workspace_id,
              current_setting('app.auth.workspace_member.id', true) as member_id,
              nullif(current_setting('app.user.permissions', true), '') as user_permissions,
              nullif(current_setting('app.workspace.permissions', true), '') as workspace_permissions`);
            return values;
          },
          { type: "http", moduleRef },
        );
      } finally {
        sessionSpy.mockRestore();
        keySpy.mockRestore();
      }
    };
    try {
      expect(await readContext(true)).toEqual({
        user_id: user.id,
        workspace_id: workspace.id,
        selected_workspace_id: workspace.id,
        member_id: member.id,
        user_permissions: null,
        workspace_permissions: null,
      });
      expect(await readContext(false)).toEqual({
        user_id: "",
        workspace_id: "",
        selected_workspace_id: workspace.id,
        member_id: "",
        user_permissions: null,
        workspace_permissions: null,
      });
      const [outside] = await admin.execute(`select
        nullif(current_setting('app.user.permissions', true), '') as user_permissions,
        nullif(current_setting('app.workspace.permissions', true), '') as workspace_permissions`);
      expect(outside).toEqual({
        user_permissions: null,
        workspace_permissions: null,
      });
    } finally {
      await admin.nativeDelete(User, user.id);
      await admin.nativeDelete(Workspace, workspace.id);
    }
  });

  it("keeps workspace member collections without introducing a user-to-member discovery dependency", () => {
    const { orm } = fixture;
    expect(orm.getMetadata(User).properties).not.toHaveProperty("members");
    expect(
      orm.getMetadata(Workspace).properties.members.targetMeta?.class,
    ).toBe(WorkspaceMember);
    expect(orm.getMetadata(Workspace).properties.members.mappedBy).toBe(
      "workspace",
    );
    expect(orm.getMetadata(Workspace).properties).not.toHaveProperty(
      "features",
    );
  });

  it("generates distinct policy names for composed policies", async () => {
    const { orm } = fixture;
    expect(
      await orm.em.execute(
        "select policyname from pg_policies where tablename = 'workspace' order by policyname",
      ),
    ).toEqual([
      { policyname: "workspace_delete_policy" },
      { policyname: "workspace_select_policy" },
      { policyname: "workspace_update_policy" },
    ]);
    expect(
      await orm.em.execute(
        "select policyname from pg_policies where tablename = 'workspace_invitation' order by policyname",
      ),
    ).toEqual([
      { policyname: "workspace_invitation_all_policy" },
      { policyname: "workspace_invitation_recipient_select_policy" },
    ]);
  });

  it("keeps child policies free of parent-workspace subqueries", async () => {
    const policies = await fixture.orm.em.execute<
      {
        qual: string;
        with_check: string | null;
      }[]
    >(
      "select qual, with_check from pg_policies where tablename in ('workspace_member', 'workspace_invitation')",
    );
    expect(policies).toHaveLength(4);
    for (const policy of policies) {
      expect(policy.qual).toContain("current_setting");
      expect(policy.qual).not.toMatch(/from\s+workspace\b|deleted_at/i);
      if (policy.with_check) {
        expect(policy.with_check).toContain("app.auth.workspace.id");
        expect(policy.with_check).not.toMatch(/exists|deleted_at/i);
      }
    }
  });

  it.each([
    "anonymous",
    "session",
    "user-key",
    "member-key",
    "non-member",
    "unconfigured-session",
  ] as const)(
    "applies native database identity directly from AuthMiddleware for %s",
    async (kind) => {
      const { orm, module, moduleRef } = fixture;
      const admin = orm.em.fork();
      const workspace = await admin.findOneOrFail(
        Workspace,
        AUTH_RLS_BOUNDARY_WORKSPACE_ID,
      );
      const user = admin.create(User, {
        name: kind,
        email: `${kind}@example.test`,
        emailVerified: true,
        permissions: [],
        roles: ["user"],
      });
      await admin.persist(user).flush();
      const isWorkspaceMember =
        kind === "session" ||
        kind === "user-key" ||
        kind === "unconfigured-session";
      let member: WorkspaceMember | undefined;
      if (isWorkspaceMember || kind === "member-key") {
        member = admin.create(WorkspaceMember, {
          type:
            kind === "member-key"
              ? WorkspaceMemberType.SERVICE_ACCOUNT
              : WorkspaceMemberType.USER,
          user: kind === "member-key" ? null : user,
          workspace,
          name: "WorkspaceMember profile",
        });
        await admin.persist(member).flush();
      }
      const hasUser = isWorkspaceMember || kind === "non-member";
      const initialEm = orm.em.fork(
        kind === "unconfigured-session"
          ? {}
          : {
              session: {
                role: "anonymous",
                variables: {
                  "app.auth.workspace.id": AUTH_RLS_BOUNDARY_WORKSPACE_ID,
                },
              },
            },
      );
      const middleware = module.get(AuthMiddleware);
      const sessionSpy = vi
        .spyOn(module.get(SessionService), "getCurrentAuthenticatedSession")
        .mockResolvedValue(
          hasUser && kind !== "user-key"
            ? { user, session: new Session() }
            : null,
        );
      const validateSpy = vi
        .spyOn(module.get(ApiKeyAuthenticationService), "validate")
        .mockResolvedValue({
          apiKey:
            kind === "member-key"
              ? Object.assign(new WorkspaceApiKey(), { member })
              : Object.assign(new UserApiKey(), {
                  user,
                }),
          user: kind === "member-key" ? null : user,
          ...(kind === "member-key" ? { member, workspace } : {}),
        } as never);
      const request = {
        headers: {
          "x-workspace": AUTH_RLS_BOUNDARY_WORKSPACE_ID,
          ...(kind.endsWith("key") ? { authorization: "Bearer sk-key" } : {}),
        },
      } as unknown as Request;
      try {
        await RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, initialEm);
            RequestContext.set(REQUEST, request);
            const next = vi.fn();
            await middleware.use(request, {} as never, next);
            expect(next).toHaveBeenCalledExactlyOnceWith();
            const em = orm.em.getContext();
            expect(
              await em.execute(
                "select current_user as role, current_setting('app.auth.user.id', true) as app_user, current_setting('app.auth.workspace.id', true) as app_workspace, current_setting('app.auth.workspace_member.id', true) as app_member",
              ),
            ).toEqual([
              {
                role: kind === "anonymous" ? "anonymous" : "authenticated",
                app_user: hasUser ? user.id : "",
                app_workspace:
                  kind === "anonymous" || kind === "non-member"
                    ? ""
                    : AUTH_RLS_BOUNDARY_WORKSPACE_ID,
                app_member: member?.id ?? "",
              },
            ]);
            if (kind === "anonymous") {
              expect(
                await em.nativeUpdate(
                  Workspace,
                  AUTH_RLS_BOUNDARY_WORKSPACE_ID,
                  {
                    name: "Denied",
                  },
                ),
              ).toBe(0);
            } else {
              expect(
                await em.nativeUpdate(
                  Workspace,
                  AUTH_RLS_BOUNDARY_WORKSPACE_ID,
                  {
                    name: kind,
                  },
                ),
              ).toBe(kind === "non-member" ? 0 : 1);
              if (hasUser) {
                expect(
                  await em.nativeUpdate(User, user.id, {
                    name: `${kind}-updated`,
                  }),
                ).toBe(1);
              }
            }
          },
          { type: "http", moduleRef },
        );
      } finally {
        sessionSpy.mockRestore();
        validateSpy.mockRestore();
      }
    },
  );

  it("allows authenticated User reads independently of permission names but denies anonymous reads", async () => {
    const { orm } = fixture;
    const admin = orm.em.fork();
    const viewer = admin.create(User, {
      name: "Viewer private",
      email: "rls-viewer@example.test",
      emailVerified: true,
    });
    const target = admin.create(User, {
      name: "Target private",
      email: "rls-target@example.test",
      emailVerified: true,
    });
    const workspace = admin.create(Workspace, {
      name: "Private profile boundary",
      slug: "private-profile-boundary",
    });
    const owner = admin.create(WorkspaceMember, {
      name: "Visible owner",
      email: "owner-contact@example.test",
      user: viewer,
      workspace,
      roles: ["owner"],
    });
    const member = admin.create(WorkspaceMember, {
      name: "Visible member",
      email: "member-contact@example.test",
      user: target,
      workspace,
    });
    await admin.persist([viewer, target, workspace, owner, member]).flush();
    const scoped = (id: string) =>
      orm.em.fork({
        session: {
          role: "authenticated",
          variables: {
            "app.auth.user.id": id,
            "app.auth.workspace.id": workspace.id,
            "app.auth.workspace_member.id": owner.id,
          },
        },
      });
    for (const id of [viewer.id, ""]) {
      const em = scoped(id);
      expect(await em.findOne(User, target.id)).not.toBeNull();
      expect(await em.findOne(User, { email: target.email })).not.toBeNull();
      expect(await em.findOne(WorkspaceMember, member.id)).toMatchObject({
        name: "Visible member",
        email: "member-contact@example.test",
      });
    }
    expect(await scoped(viewer.id).findOne(User, viewer.id)).not.toBeNull();
    for (const permission of ["admin.user:read", "account-admin:view"]) {
      await admin.nativeUpdate(User, viewer.id, { permissions: [permission] });
      expect(await scoped(viewer.id).findOne(User, target.id)).not.toBeNull();
    }
    await admin.nativeUpdate(User, viewer.id, {
      permissions: [],
      roles: ["admin"],
    });
    // User profile authorization belongs to Services, not the SELECT policy.
    expect(await scoped(viewer.id).findOne(User, target.id)).not.toBeNull();
    expect(await scoped(viewer.id).findOne(User, target.id)).not.toBeNull();
    await admin.nativeUpdate(User, viewer.id, { roles: ["user"] });
    expect(await scoped(viewer.id).findOne(User, target.id)).not.toBeNull();
    const anonymous = orm.em.fork({ session: { role: "anonymous" } });
    expect(await anonymous.findOne(User, target.id)).toBeNull();

    const options: AuthModuleOptions = {
      features: {
        workspace: { enabled: true },
        user: { permissions: ["account-admin:view"], roles: { user: [] } },
      },
      buildAbility: ({ builder: rules }) => {
        rules.cannot(["read"], User, { id: { $ne: target.id } });
      },
    };
    await fixture.withModule(options, async (childModule) => {
      const service = childModule.get(UserService);
      const authContext = childModule.get(AuthContextService);
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, scoped(viewer.id));
          viewer.roles = ["user"];
          viewer.permissions = ["account-admin:view", "admin.user:read"];
          RequestContext.set(User, viewer);
          authContext.refresh();
          expect(await service.getUser(target.id)).toMatchObject({
            email: target.email,
          });
          expect(await service.getUserByEmail(target.email)).toMatchObject({
            id: target.id,
          });
          expect(
            (
              await service.getUserConnection({
                first: 10,
                filter: { id: target.id },
              })
            ).edges.map(({ node }) => node.id),
          ).toContain(target.id);
          // Class-level grants must not bypass conditional profile authorization.
          await expect(service.getUser(viewer.id)).rejects.toThrow(
            "not allowed",
          );
          await expect(service.getUserByEmail(viewer.email)).rejects.toThrow(
            "not allowed",
          );
          viewer.permissions = [];
          authContext.refresh();
          await expect(service.getUser(target.id)).rejects.toThrow(
            "not allowed",
          );
          await expect(
            service.getUserConnection({ first: 10 }),
          ).rejects.toThrow("not allowed");
        },
        { type: "test", moduleRef: childModule.get(ModuleRef) },
      );
    });
  });

  it("authorizes User writes and cross-user Session reads through built-in grants in Services", async () => {
    const { orm } = fixture;
    const admin = orm.em.fork();
    const actor = admin.create(User, {
      name: "Custom administrator",
      emailVerified: true,
      email: `${randomUUID()}@example.test`,
      roles: ["user"],
      permissions: ["account-admin:manage"],
    });
    const target = admin.create(User, {
      name: "Target",
      emailVerified: true,
      email: `${randomUUID()}@example.test`,
    });
    const session = admin.create(Session, {
      user: target,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    await admin.persist([actor, target, session]).flush();
    const options: AuthModuleOptions = {
      features: {
        workspace: { enabled: true },
        user: { permissions: ["account-admin:manage"], roles: { user: [] } },
      },
    };
    const em = orm.em.fork({
      session: {
        role: "authenticated",
        variables: { "app.auth.user.id": actor.id },
      },
    });
    try {
      await fixture.withModule(options, async (childModule) => {
        const users = childModule.get(AdminUserService);
        const sessions = childModule.get(SessionService);
        const authContext = childModule.get(AuthContextService);
        await RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, em);
            RequestContext.set(User, actor);
            const authorize = () => {
              authContext.refresh();
            };
            actor.permissions = ["account-admin:manage"];
            authorize();
            await expect(
              users.updateUser(target.id, { name: "Denied" }),
            ).rejects.toThrow("not allowed");
            await expect(users.deleteUser(target.id)).rejects.toThrow(
              "not allowed",
            );
            await expect(
              sessions.getSessionConnectionByUser(target, { first: 10 }),
            ).rejects.toThrow("not allowed");
            actor.permissions = [
              "admin.user:update",
              "admin.user:delete",
              "admin.session:read",
            ];
            authorize();
            expect(
              await users.updateUser(target.id, { name: "Allowed" }),
            ).toMatchObject({ name: "Allowed" });
            expect(
              (
                await sessions.getSessionConnectionByUser(target, { first: 10 })
              ).edges.map(({ node }) => node.id),
            ).toEqual([session.id]);
            expect(await users.deleteUser(target.id)).toMatchObject({
              id: target.id,
            });
            expect(await admin.count(User, target.id)).toBe(0);
            expect(await admin.count(Session, session.id)).toBe(0);
            expect(em.getSessionContext()?.variables).toEqual({
              "app.auth.user.id": actor.id,
            });
          },
          { type: "test", moduleRef: childModule.get(ModuleRef) },
        );
      });
    } finally {
      await admin.nativeDelete(User, { id: [actor.id, target.id] });
    }
  });
});
