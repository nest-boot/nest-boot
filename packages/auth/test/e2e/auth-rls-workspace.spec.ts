import { randomUUID } from "node:crypto";

import { EntityManager } from "@mikro-orm/core";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import type { Request } from "express";

import { ApiKeyAuthenticationService } from "../../src/api-key/services/api-key-authentication.service.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import {
  AuthMiddleware,
  Session,
  SessionService,
  User,
  Workspace,
  WorkspaceInvitation,
  WorkspaceInvitationService,
  WorkspaceMember,
  WorkspaceMemberStatus,
  WorkspaceService,
} from "../../src/index.js";
import { stageIdentity } from "../fixtures/auth-context.fixture.js";
import {
  type AuthRlsFixture,
  createAuthRlsFixture,
} from "../fixtures/auth-rls.fixture.js";

describe("Auth services and native workspace RLS boundaries", () => {
  let fixture: AuthRlsFixture;

  beforeAll(async () => {
    fixture = await createAuthRlsFixture();
  });

  afterAll(async () => {
    await fixture?.close();
  });

  describe("workspace policy boundaries", () => {
    let user: User;
    let current: Workspace;
    let foreign: Workspace;
    let unrelated: Workspace;
    let ownWorkspaceMember: WorkspaceMember;
    let foreignWorkspaceMember: WorkspaceMember;
    let foreignWorkspaceInvitation: WorkspaceInvitation;

    const scoped = (
      workspaceId: string,
      userId = user.id,
      role = "authenticated",
    ) =>
      fixture.orm.em.fork({
        session: {
          role,
          variables: {
            "app.auth.user.id": userId,
            "app.auth.workspace.id": workspaceId,
            "app.auth.workspace_member.id": ownWorkspaceMember.id,
          },
        },
      });

    beforeAll(async () => {
      const admin = fixture.orm.em.fork();
      user = admin.create(User, {
        name: "Policy user",
        email: "policy-user@example.test",
        emailVerified: true,
        permissions: [],
        roles: ["user"],
      });
      current = admin.create(Workspace, { name: "Current", slug: "current" });
      foreign = admin.create(Workspace, { name: "Foreign", slug: "foreign" });
      unrelated = admin.create(Workspace, {
        name: "Unrelated",
        slug: "unrelated",
      });
      ownWorkspaceMember = admin.create(WorkspaceMember, {
        user,
        workspace: current,
        name: "WorkspaceMember profile",
      });
      foreignWorkspaceMember = admin.create(WorkspaceMember, {
        user,
        workspace: foreign,
        status: WorkspaceMemberStatus.DISABLED,
        name: "WorkspaceMember profile",
      });
      foreignWorkspaceInvitation = admin.create(WorkspaceInvitation, {
        email: user.email,
        inviter: user,
        workspace: foreign,
        expiresAt: new Date(Date.now() + 60000),
      });
      await admin
        .persist([
          user,
          current,
          foreign,
          unrelated,
          ownWorkspaceMember,
          foreignWorkspaceMember,
          foreignWorkspaceInvitation,
        ])
        .flush();
    });

    it.each(["selected", "unselected"] as const)(
      "allows reading but not changing own foreign memberships with a %s workspace",
      async (selection) => {
        const em = scoped(selection === "selected" ? current.id : "");
        expect(
          await em.findOne(WorkspaceMember, foreignWorkspaceMember.id),
        ).not.toBeNull();
        expect(
          await em.nativeUpdate(WorkspaceMember, foreignWorkspaceMember.id, {
            status: WorkspaceMemberStatus.ACTIVE,
          }),
        ).toBe(0);
        expect(
          await em.nativeDelete(WorkspaceMember, foreignWorkspaceMember.id),
        ).toBe(0);
      },
    );

    it.each(["user", "member-key"] as const)(
      "rejects cross-workspace member inserts and moves for a %s identity",
      async (identity) => {
        const em = scoped(current.id, identity === "user" ? user.id : "");
        await expect(
          em.insert(WorkspaceMember, {
            id: randomUUID(),
            user: user.id,
            workspace: unrelated.id,
            name: "WorkspaceMember profile",
          }),
        ).rejects.toThrow(/row.level security/i);
        await expect(
          em.nativeUpdate(WorkspaceMember, ownWorkspaceMember.id, {
            workspace: unrelated.id,
          }),
        ).rejects.toThrow(/row.level security/i);
        expect(
          await em.nativeUpdate(WorkspaceMember, ownWorkspaceMember.id, {
            status: WorkspaceMemberStatus.ACTIVE,
          }),
        ).toBe(1);
      },
    );

    it.each(["user", "member-key"] as const)(
      "isolates invitation reads and writes for a %s identity",
      async (identity) => {
        const em = scoped(current.id, identity === "user" ? user.id : "");
        expect(
          (await em.find(WorkspaceInvitation, {})).map(({ id }) => id),
        ).toEqual(identity === "user" ? [foreignWorkspaceInvitation.id] : []);
        expect(
          await em.nativeUpdate(
            WorkspaceInvitation,
            foreignWorkspaceInvitation.id,
            {
              email: "must-not-change@example.test",
            },
          ),
        ).toBe(0);
        expect(
          await em.nativeDelete(
            WorkspaceInvitation,
            foreignWorkspaceInvitation.id,
          ),
        ).toBe(0);
        await expect(
          em.insert(WorkspaceInvitation, {
            id: randomUUID(),
            workspace: foreign.id,
            inviter: user.id,
            email: `${identity}@example.test`,
            expiresAt: new Date(),
          }),
        ).rejects.toThrow(/row.level security/i);

        const id = await em.insert(WorkspaceInvitation, {
          id: randomUUID(),
          workspace: current.id,
          inviter: user.id,
          email: `${identity}@example.test`,
          expiresAt: new Date(),
        });
        expect(await em.findOne(WorkspaceInvitation, id)).not.toBeNull();
        await expect(
          em.nativeUpdate(WorkspaceInvitation, id, {
            workspace: foreign.id,
          }),
        ).rejects.toThrow(/row.level security/i);
        expect(
          await em.nativeUpdate(WorkspaceInvitation, id, {
            email: `updated-${identity}@example.test`,
          }),
        ).toBe(1);
        expect(await em.nativeDelete(WorkspaceInvitation, id)).toBe(1);
      },
    );

    it("permits recipient reads without workspace membership while denying unrelated identities and writes", async () => {
      const em = scoped("");
      expect(
        (await em.find(WorkspaceInvitation, {})).map(({ id }) => id),
      ).toEqual([foreignWorkspaceInvitation.id]);
      expect(
        await em.nativeDelete(
          WorkspaceInvitation,
          foreignWorkspaceInvitation.id,
        ),
      ).toBe(0);
      const service = fixture.module.get(WorkspaceInvitationService);
      await RequestContext.run(
        async () => {
          stageIdentity({ user });
          RequestContext.set(EntityManager, em);
          expect(
            (
              await service.getWorkspaceInvitation(
                foreignWorkspaceInvitation.id,
              )
            )?.id,
          ).toBe(foreignWorkspaceInvitation.id);
          RequestContext.set(EntityManager, scoped("", ""));
          expect(
            await service.getWorkspaceInvitation(foreignWorkspaceInvitation.id),
          ).toBeNull();
          RequestContext.set(
            EntityManager,
            scoped("", "00000000-0000-4000-8000-000999999999"),
          );
          expect(
            await service.getWorkspaceInvitation(foreignWorkspaceInvitation.id),
          ).toBeNull();
          RequestContext.set(EntityManager, em);
          expect(
            (
              await service.getWorkspaceInvitationConnectionByUser(user, {
                first: 20,
              })
            ).edges.map(({ node }) => node.id),
          ).toContain(foreignWorkspaceInvitation.id);
          // Even an authorized service caller cannot override the database identity.
          RequestContext.set(
            EntityManager,
            scoped("", "00000000-0000-4000-8000-000999999999"),
          );
          const hidden = await service.getWorkspaceInvitationConnectionByUser(
            user,
            { first: 20 },
          );
          expect(hidden.edges).toEqual([]);
          expect(hidden.edges.length).toBe(0);
          expect(
            em.getSessionContext()?.variables?.["app.auth.workspace.id"],
          ).toBe("");
        },
        { type: "test", moduleRef: fixture.moduleRef },
      );
    });

    it("creates a workspace and owner in an isolated transaction before selecting a workspace", async () => {
      const em = scoped("");
      const pendingUser = await em.findOneOrFail(User, user.id);
      pendingUser.name = "Unrelated pending change";
      const authContext = fixture.module.get(AuthContextService);
      const workspaceService = fixture.module.get(WorkspaceService);
      const workspace = await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          stageIdentity({ user: pendingUser });
          authContext.refresh();
          const result = await workspaceService.createWorkspace(pendingUser, {
            name: "Created via service",
            slug: "created-via-service",
          });
          expect(RequestContext.get(EntityManager)).toBe(em);
          return result;
        },
        { type: "test", moduleRef: fixture.moduleRef },
      );
      const admin = fixture.orm.em.fork();
      const owner = await admin.findOneOrFail(WorkspaceMember, {
        user: user.id,
        workspace: workspace.id,
      });
      expect(owner.roles).toEqual(["owner"]);
      expect(owner.status).toBe(WorkspaceMemberStatus.ACTIVE);
      expect((await admin.findOneOrFail(User, user.id)).name).toBe(
        "Policy user",
      );
      expect(em.getSessionContext()?.variables?.["app.auth.workspace.id"]).toBe(
        "",
      );
    });

    it("rolls back workspace creation when owner membership persistence fails", async () => {
      const em = scoped("");
      const name = "Must roll back";
      const missingUser = Object.assign(new User(), {
        id: "00000000-0000-4000-8000-036854775807",
        name: "Missing",
        email: "missing@example.test",
      });
      const authContext = fixture.module.get(AuthContextService);
      const workspaceService = fixture.module.get(WorkspaceService);
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          stageIdentity({ user: missingUser });
          authContext.refresh();
          await expect(
            workspaceService.createWorkspace(missingUser, {
              name,
              slug: "must-roll-back",
            }),
          ).rejects.toThrow(/foreign key/i);
        },
        { type: "test", moduleRef: fixture.moduleRef },
      );
      expect(await fixture.orm.em.fork().count(Workspace, { name })).toBe(0);
    });

    it("requires the authorized service to create workspaces", async () => {
      const em = scoped("");
      await expect(
        em.insert(Workspace, {
          id: randomUUID(),
          name: "Direct insert is denied",
          slug: "direct-insert",
        }),
      ).rejects.toThrow(/row.level security/i);
      // Check SQL without RETURNING too: no request-role INSERT policy exists.
      await expect(
        em.execute(
          "insert into workspace (id, name, slug) values (gen_random_uuid(), ?, ?)",
          ["Direct insert without returning is denied", "direct-insert-sql"],
        ),
      ).rejects.toThrow(/row.level security/i);
    });

    const accessMatrix = (
      ["anonymous", "self", "other-member", "member-key"] as const
    ).flatMap((identity) =>
      (["current", "foreign", "deleted"] as const).flatMap((scope) =>
        (["workspace_member", "workspace_invitation"] as const).map(
          (table) => ({
            identity,
            scope,
            table,
          }),
        ),
      ),
    );

    it.each(accessMatrix)(
      "$identity accessing $table in a $scope workspace respects read/write boundaries",
      async ({ identity, scope, table }) => {
        const admin = fixture.orm.em.fork();
        const targetWorkspace = admin.create(Workspace, {
          name: "Matrix target",
          slug: `matrix-${crypto.randomUUID().slice(0, 8)}`,
        });
        const otherUser = admin.create(User, {
          name: "Other member",
          email: `${randomUUID()}@example.test`,
          emailVerified: true,
          permissions: [],
          roles: ["user"],
        });
        const targetWorkspaceMember = admin.create(WorkspaceMember, {
          workspace: targetWorkspace,
          user: identity === "other-member" ? otherUser : user,
          name: "WorkspaceMember profile",
        });
        const targetWorkspaceInvitation = admin.create(WorkspaceInvitation, {
          workspace: targetWorkspace,
          inviter: user,
          email: `${randomUUID()}@example.test`,
          expiresAt: new Date(Date.now() + 60000),
        });
        await admin
          .persist([
            targetWorkspace,
            otherUser,
            targetWorkspaceMember,
            targetWorkspaceInvitation,
          ])
          .flush();

        const em = scoped(
          scope === "foreign" ? current.id : targetWorkspace.id,
          identity === "anonymous" || identity === "member-key" ? "" : user.id,
          identity === "anonymous" ? "anonymous" : "authenticated",
        );
        if (scope === "deleted") {
          // Simulate deletion after authentication; foreign keys remove all children.
          await admin.nativeDelete(Workspace, targetWorkspace.id);
        }
        const targetId =
          table === "workspace_member"
            ? targetWorkspaceMember.id
            : targetWorkspaceInvitation.id;
        const read = () =>
          em.execute(`select id from ${table} where id = ?`, [targetId]);
        const update = () =>
          em.execute(
            `update ${table} set status = status where id = ? returning id`,
            [targetId],
          );
        const remove = () =>
          em.execute(`delete from ${table} where id = ? returning id`, [
            targetId,
          ]);
        const insert = () =>
          table === "workspace_member"
            ? em.execute(
                "insert into workspace_member (id, workspace_id, user_id, name) values (gen_random_uuid(), ?, ?, ?)",
                [
                  targetWorkspace.id,
                  identity === "other-member" ? user.id : otherUser.id,
                  "New member",
                ],
              )
            : em.execute(
                "insert into workspace_invitation (id, workspace_id, inviter_id, email, expires_at) values (?, ?, ?, ?, now())",
                [
                  randomUUID(),
                  targetWorkspace.id,
                  user.id,
                  `${randomUUID()}@example.test`,
                ],
              );

        if (identity === "anonymous") {
          expect(await read()).toEqual([]);
          expect(await update()).toEqual([]);
          expect(await remove()).toEqual([]);
          await expect(insert()).rejects.toThrow(/row.level security/i);
          return;
        }

        if (scope === "deleted") {
          expect(await read()).toEqual([]);
          expect(await update()).toEqual([]);
          expect(await remove()).toEqual([]);
          await expect(insert()).rejects.toThrow(/foreign key/i);
          return;
        }
        const canWrite = scope !== "foreign";
        const canRead =
          canWrite ||
          (scope === "foreign" &&
            identity === "self" &&
            table === "workspace_member");
        expect(await read()).toHaveLength(canRead ? 1 : 0);
        expect(await update()).toHaveLength(canWrite ? 1 : 0);
        if (canWrite) {
          await insert();
        } else {
          await expect(insert()).rejects.toThrow(/row.level security/i);
        }
        expect(await remove()).toHaveLength(canWrite ? 1 : 0);
      },
    );

    it("does not activate a deleted workspace on a new authenticated request", async () => {
      const admin = fixture.orm.em.fork();
      const workspace = admin.create(Workspace, {
        name: "Deleted before authentication",
        slug: "deleted-before-authentication",
      });
      const member = admin.create(WorkspaceMember, {
        workspace,
        user,
        name: "WorkspaceMember profile",
      });
      await admin.persist([workspace, member]).flush();
      await admin.nativeDelete(Workspace, workspace.id);
      const initialEm = scoped(workspace.id, user.id, "anonymous");
      const middleware = fixture.module.get(AuthMiddleware);
      const sessionSpy = vi
        .spyOn(
          fixture.module.get(SessionService),
          "getCurrentAuthenticatedSession",
        )
        .mockResolvedValue({ user, session: new Session() });
      const keySpy = vi.spyOn(
        fixture.module.get(ApiKeyAuthenticationService),
        "validate",
      );
      const request = {
        headers: { "x-workspace": workspace.id },
      } as unknown as Request;
      try {
        await RequestContext.run(
          async () => {
            RequestContext.set(EntityManager, initialEm);
            RequestContext.set(REQUEST, request);
            const next = vi.fn();
            await middleware.use(request, {} as never, next);
            expect(next).toHaveBeenCalledExactlyOnceWith();
            expect(RequestContext.get(Workspace)).toBeUndefined();
            const em = RequestContext.getOrThrow(EntityManager);
            expect(
              em.getSessionContext()?.variables?.["app.auth.workspace.id"],
            ).toBe("");
            await expect(
              em.insert(WorkspaceMember, {
                id: randomUUID(),
                workspace: workspace.id,
                name: "WorkspaceMember profile",
              }),
            ).rejects.toThrow(/row.level security/i);
          },
          { type: "http", moduleRef: fixture.moduleRef },
        );
      } finally {
        sessionSpy.mockRestore();
        keySpy.mockRestore();
      }
    });

    it("permanently deletes through the authorized service with scoped RLS and foreign-key cascades", async () => {
      const admin = fixture.orm.em.fork();
      const workspace = admin.create(Workspace, {
        name: "Permanent deletion",
        slug: "permanent-deletion",
      });
      const owner = admin.create(WorkspaceMember, {
        workspace,
        user,
        roles: ["owner"],
        name: "WorkspaceMember profile",
      });
      const invitation = admin.create(WorkspaceInvitation, {
        workspace,
        inviter: user,
        email: "permanent-delete@example.test",
        expiresAt: new Date(Date.now() + 60000),
      });
      await admin.persist([workspace, owner, invitation]).flush();
      const em = scoped(workspace.id);
      const authContext = fixture.module.get(AuthContextService);
      const workspaceService = fixture.module.get(WorkspaceService);
      const result = await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          stageIdentity({ user, workspace, member: owner });
          authContext.refresh();
          return await workspaceService.deleteWorkspace(workspace);
        },
        { type: "test", moduleRef: fixture.moduleRef },
      );
      expect(result.id).toBe(workspace.id);
      expect(await admin.count(Workspace, workspace.id)).toBe(0);
      expect(await admin.count(WorkspaceMember, owner.id)).toBe(0);
      expect(await admin.count(User, user.id)).toBe(1);
      expect(
        await scoped(workspace.id).findOne(Workspace, workspace.id),
      ).toBeNull();
      expect(
        await em.nativeUpdate(Workspace, workspace.id, { name: "Denied" }),
      ).toBe(0);
      expect(await admin.count(WorkspaceInvitation, invitation.id)).toBe(0);
    });
  });

  it("requires user-backed members with independent workspace-visible profiles", async () => {
    const { orm } = fixture;
    const admin = orm.em.fork();
    const user = admin.create(User, {
      name: "Private user",
      email: "baseline-user@example.test",
      emailVerified: true,
    });
    const workspace = admin.create(Workspace, {
      name: "Baseline membership",
      slug: "baseline-membership",
    });
    await admin.persist([user, workspace]).flush();
    const member = admin.create(WorkspaceMember, {
      user,
      workspace,
      name: "Shared member",
      email: "shared@example.test",
    });
    await admin.persist(member).flush();
    expect(await admin.findOneOrFail(WorkspaceMember, member.id)).toMatchObject(
      {
        name: "Shared member",
        email: "shared@example.test",
        type: "USER",
        user: { id: user.id },
      },
    );
    const [generatedService] = await admin.execute<
      { id: string; type: string }[]
    >(
      "insert into workspace_member (id, workspace_id, name) values (gen_random_uuid(), ?, ?) returning id, type",
      [workspace.id, "Generated service account"],
    );
    expect(generatedService.type).toBe("SERVICE_ACCOUNT");
    await admin.nativeDelete(WorkspaceMember, generatedService.id);

    for (const [sql, params] of [
      [
        "insert into workspace_member (id, workspace_id, name, type) values (gen_random_uuid(), ?, ?, 'USER')",
        [workspace.id, "Explicit generated column write"],
      ],
      [
        "insert into workspace_member (id, workspace_id, user_id) values (gen_random_uuid(), ?, ?)",
        [workspace.id, user.id],
      ],
    ] as const) {
      await expect(admin.execute(sql, [...params])).rejects.toThrow(
        /not-null constraint|generated column|non-DEFAULT value/i,
      );
    }
    expect(
      await admin.execute(
        "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'workspace_member' and column_name in ('type', 'searchable_name') order by column_name",
      ),
    ).toEqual([{ column_name: "searchable_name" }, { column_name: "type" }]);
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe("");
  });
});
