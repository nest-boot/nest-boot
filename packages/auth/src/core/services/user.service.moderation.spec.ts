import { ref } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, NotFoundException } from "@nestjs/common";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { createUserServiceTest as createService } from "../../../test/fixtures/user-service.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import type { ApiKeyObject } from "../../api-key/dtos/api-key.object.js";
import { UserApiKey } from "../../api-key/dtos/user-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { UserService } from "./user.service.js";

// Unit tests freeze and rewind time; keep generated IDs independent of that clock.
vi.mock("sonyflake-js", () => {
  let id = 0n;
  return { Sonyflake: { next: () => ++id } };
});

describe("UserService moderation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records the final API-key use atomically before self-ban clears authentication", async () => {
    const { service, em } = createService();
    const user = Object.assign(persistedEntity(new User()), {
      id: "self",
      banned: false,
    });
    const key = Object.assign(new UserApiKey(persistedEntity(new ApiKey())), {
      id: "key",
      user: ref(User, user),
      lastUsedAt: null,
    });
    await RequestContext.run(
      async () => {
        RequestContext.set(User, user);
        RequestContext.set<ApiKeyObject | null>(ApiKey, key);
        em.nativeUpdate.mockRejectedValueOnce(new Error("Usage write failed"));
        await expect(service.banUser(user)).rejects.toThrow(
          "Usage write failed",
        );
        expect(user.banned).toBe(false);
        expect(key.lastUsedAt).toBeNull();
        expect(RequestContext.get(ApiKey)).toBe(key);
        em.nativeUpdate.mockImplementationOnce(() => {
          expect(RequestContext.get(ApiKey)).toBe(key);
          return Promise.resolve(1);
        });
        await service.banUser(user);
        expect(em.nativeUpdate).toHaveBeenLastCalledWith(
          ApiKey,
          { id: key.id },
          {
            lastUsedAt: expect.any(Date),
            updatedAt: expect.any(Date),
          },
        );
        expect(user.banned).toBe(true);
        expect(RequestContext.get(ApiKey)).toBeUndefined();
        expect(RequestContext.get(User)).toBeUndefined();
      },
      { type: "test" },
    );
  });
  it.each(["self", "impersonator"] as const)(
    "revokes %s identity only after a ban commits",
    async (target) => {
      const { service, em } = createService();
      const user = Object.assign(persistedEntity(new User()), {
        id: "target",
        banned: false,
        banReason: null,
        banExpiresAt: null,
      });
      const current =
        target === "self"
          ? user
          : Object.assign(persistedEntity(new User()), { id: "impersonated" });
      const session = Object.assign(persistedEntity(new Session()), {
        user: current,
        impersonatedBy: target === "impersonator" ? user : null,
      });
      await RequestContext.run(
        async () => {
          RequestContext.set(User, current);
          RequestContext.set(Session, session);
          em.isInTransaction.mockReturnValue(false);
          em.flush.mockRejectedValueOnce(new Error("Commit failed"));
          await expect(service.banUser(user)).rejects.toThrow("Commit failed");
          expect(user.banned).toBe(false);
          expect(user.banReason).toBeNull();
          expect(user.banExpiresAt).toBeNull();
          expect(RequestContext.get(User)).toBe(current);
          expect(RequestContext.get(Session)).toBe(session);
          await service.banUser(user);
          expect(user.banned).toBe(true);
          expect(RequestContext.get(User)).toBeUndefined();
          expect(RequestContext.get(Session)).toBeUndefined();
        },
        { type: "test" },
      );
    },
  );
  it("refreshes ban-dependent abilities only after an own unban commits", async () => {
    const { em, options, userDeletionService } = createService(true, {
      buildAbility: ({ builder: { cannot }, user }) => {
        if (!user) {
          return;
        }
        if (!user.banned) {
          cannot("delete", User);
        }
      },
    });
    const service = new UserService(
      em,
      options,
      {} as HashService,
      userDeletionService,
      createTestAuthContext(em, options),
    );
    const session = mockRlsContext(em);
    const previous = {
      banned: true,
      banReason: "Expired",
      banExpiresAt: new Date(0),
    };
    const user = Object.assign(persistedEntity(new User()), {
      id: "self",
      roles: ["admin"],
      permissions: [],
      ...previous,
    });
    await RequestContext.run(
      async () => {
        const ability = new AuthAbility([{ action: "delete", subject: User }]);
        RequestContext.set(User, user);
        RequestContext.set(AuthAbility, ability);
        em.flush.mockRejectedValueOnce(new Error("Commit failed"));
        await expect(service.unbanUser(user)).rejects.toThrow("Commit failed");
        expect.soft(user).toMatchObject(previous);
        expect(RequestContext.get(AuthAbility)).toBe(ability);
        await service.unbanUser(user);
        expect(user).toMatchObject({
          banned: false,
          banReason: null,
          banExpiresAt: null,
        });
        expect(RequestContext.get(AuthAbility)?.can("delete", User)).toBe(
          false,
        );
        expect(em.fork).not.toHaveBeenCalled();
        expect(em.getSessionContext()).toEqual(session);
      },
      { type: "test" },
    );
  });
  it("classifies users with any configured admin role as administrators", () => {
    const { service } = createService(true, {
      adminRoles: ["admin", "superadmin"],
      permissions: [],
      roles: { admin: [], superadmin: [], user: [] },
    });
    expect(
      service.isAdmin(
        Object.assign(persistedEntity(new User()), { roles: ["auditor"] }),
      ),
    ).toBe(false);
    expect(
      service.isAdmin(
        Object.assign(persistedEntity(new User()), {
          roles: ["auditor", "superadmin"],
        }),
      ),
    ).toBe(true);
  });
  it("resolves administration targets by ID with action permissions, not user:read", async () => {
    const { em, service, authorization } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    em.findOne.mockResolvedValue(user);
    await service.banUser(user.id);
    await service.unbanUser(user.id);
    expect(authorization.authorize).toHaveBeenCalledWith("ban", User);
    expect(authorization.authorize).not.toHaveBeenCalledWith("read", User);
    expect(em.findOne).toHaveBeenCalledWith(
      User,
      { id: user.id },
      { refresh: true },
    );
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    em.findOne.mockClear();
    await expect(service.banUser(user.id)).rejects.toThrow(ForbiddenException);
    expect(em.findOne).not.toHaveBeenCalled();
  });
  it("bans, revokes sessions, and unbans a user", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-02T00:00:00Z"));
    const { em, service } = createService();
    const user = persistedEntity(new User());
    em.nativeDelete.mockResolvedValue(1);
    await service.banUser(user, {
      banExpiresIn: 3600,
      banReason: "abuse",
    });
    expect(user.banned).toBe(true);
    expect(user.banReason).toBe("abuse");
    expect(user.banExpiresAt).toEqual(new Date("2026-09-02T01:00:00Z"));
    expect(em.nativeDelete).toHaveBeenCalledTimes(1);
    expect(em.nativeDelete).toHaveBeenCalledWith(Session, {
      $or: [{ user: user.id }, { impersonatedBy: user }],
    });
    await service.unbanUser(user);
    expect(user.banned).toBe(false);
    expect(user.banReason).toBeNull();
    expect(user.banExpiresAt).toBeNull();
    vi.useRealTimers();
  });
  it.each([0, -1, 1.5, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER])(
    "rejects an invalid ban lifetime of %s seconds",
    async (banExpiresIn) => {
      const { em, service } = createService();
      const user = persistedEntity(new User());
      await expect(service.banUser(user, { banExpiresIn })).rejects.toThrow(
        "Ban duration must be a positive integer",
      );
      expect(user.banned).toBe(false);
      expect(em.nativeDelete).not.toHaveBeenCalled();
      expect(em.flush).not.toHaveBeenCalled();
    },
  );
  it("creates and restores impersonation sessions", async () => {
    const { em, service } = createService();
    const administrator = Object.assign(persistedEntity(new User()), {
      id: "admin-1",
      roles: ["admin"],
    });
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    const impersonation = await service.impersonateUser(administrator, user, {
      ipAddress: "127.0.0.1",
    });
    expect(impersonation.user).toBe(user);
    expect(impersonation.session.impersonatedBy).toBe(administrator);
    expect(impersonation.session.user.id).toBe("user-1");
    em.findOne.mockResolvedValue(administrator);
    const restored = await service.stopImpersonating(impersonation.session);
    expect(restored?.user).toBe(administrator);
    expect(restored?.session.user.id).toBe("admin-1");
    expect(em.remove).toHaveBeenCalledWith(impersonation.session);
  });
  it("checks the scoped ability when impersonating an administrator", async () => {
    const { authorization, service } = createService();
    const target = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    const administrator = Object.assign(persistedEntity(new User()), {
      roles: ["admin"],
    });
    vi.mocked(authorization.authorize).mockImplementation((action) => {
      if (action === "impersonate-admin") {
        throw new ForbiddenException();
      }
    });
    await expect(
      service.impersonateUser(administrator, target),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      1,
      "impersonate",
      User,
    );
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      2,
      "impersonate",
      target,
    );
    expect(authorization.authorize).toHaveBeenNthCalledWith(
      3,
      "impersonate-admin",
      target,
    );
  });
  it("revokes an impersonation session instead of restoring a banned administrator", async () => {
    const { em, service } = createService();
    const administrator = Object.assign(persistedEntity(new User()), {
      banned: true,
      banExpiresAt: null,
      id: "admin-1",
    });
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    const impersonation = await service.impersonateUser(
      Object.assign(persistedEntity(new User()), {
        id: "issuer-1",
        roles: ["admin"],
      }),
      user,
    );
    impersonation.session.impersonatedBy = ref(User, administrator);
    em.findOne.mockResolvedValue(administrator);
    let committed = false;
    em.transactional.mockImplementation(async (callback) => {
      const result = await callback(em);
      committed = true;
      return result;
    });
    await expect(
      service.stopImpersonating(impersonation.session),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(em.remove).toHaveBeenCalledWith(impersonation.session);
    expect(em.flush).toHaveBeenCalled();
    expect(committed).toBe(true);
  });
  it("rejects banned targets and handles incomplete impersonation state", async () => {
    const { em, service } = createService();
    const administrator = Object.assign(persistedEntity(new User()), {
      id: "admin-1",
      roles: ["admin"],
    });
    const bannedUser = Object.assign(persistedEntity(new User()), {
      banned: true,
      id: "user-1",
    });
    await expect(
      service.impersonateUser(administrator, bannedUser),
    ).rejects.toThrow("Banned users cannot be impersonated");
    const session = persistedEntity(new Session());
    session.impersonatedBy = null;
    await expect(service.stopImpersonating(session)).resolves.toBeNull();
    session.impersonatedBy = ref(User, administrator);
    em.findOne.mockResolvedValue(null);
    await expect(service.stopImpersonating(session)).resolves.toBeNull();
  });
  it("propagates unexpected user deletion failures", async () => {
    const { service, userDeletionService } = createService();
    const error = new Error("database unavailable");
    userDeletionService.deleteUser.mockRejectedValue(error);
    await expect(service.deleteUser(persistedEntity(new User()))).rejects.toBe(
      error,
    );
  });
  it("delegates user deletion to the transactional deletion coordinator", async () => {
    const { service, userDeletionService } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    await expect(service.deleteUser(user)).resolves.toBe(user);
    expect(userDeletionService.deleteUser).toHaveBeenCalledWith("user-1");
  });
  it("does not report success when the user disappears before deletion", async () => {
    const { service, userDeletionService } = createService();
    userDeletionService.deleteUser.mockResolvedValue(null);
    await expect(
      service.deleteUser(persistedEntity(new User())),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
  it.each(["roles", "permissions", "profile", "ban"] as const)(
    "rejects own %s changes inside an outer transaction before modifying the identity",
    async (field) => {
      const { service, em } = createService();
      const user = Object.assign(persistedEntity(new User()), {
        id: "self",
        roles: ["admin"],
        permissions: ["user:delete"],
        emailVerified: true,
        banned: true,
      });
      em.isInTransaction.mockReturnValue(true);
      await RequestContext.run(
        async () => {
          RequestContext.set(User, user);
          const result =
            field === "roles"
              ? service.setUserRoles(user, ["user"])
              : field === "permissions"
                ? service.setUserPermissions(user, [])
                : field === "profile"
                  ? service.updateUser(user, { emailVerified: false })
                  : service.unbanUser(user);
          await expect(result).rejects.toThrow("outside an active transaction");
          expect(user.roles).toEqual(["admin"]);
          expect(user.permissions).toEqual(["user:delete"]);
          expect(user.emailVerified).toBe(true);
          expect(user.banned).toBe(true);
          expect(em.flush).not.toHaveBeenCalled();
        },
        { type: "test" },
      );
    },
  );
});

describe("conditional authorization", () => {
  describe("conditional service authorization", () => {
    it.each(
      (
        [
          "member",
          "user-invitation",
          "workspace-invitation",
          "user",
          "workspace",
          "session",
        ] as const
      ).filter((_row, index) => index === 3),
    )(
      "uses the ownership or instance-ability boundary for %s connections",
      async (kind) => {
        await withIdentity(
          async ({
            workspaceMemberService,
            workspaceInvitationService,
            workspaceService,
            userService,
            sessionService,
            user,
            workspace,
          }) => {
            const Entity =
              kind === "member"
                ? WorkspaceMember
                : kind === "user"
                  ? User
                  : kind === "workspace"
                    ? Workspace
                    : kind === "session"
                      ? Session
                      : WorkspaceInvitation;
            const node = Object.assign(new Entity(), { id: "allowed" });
            const result = {
              edges: [{ node, cursor: "cursor" }],
              pageInfo: { hasNextPage: true },
            };
            vi.spyOn(ConnectionManager.prototype, "find").mockResolvedValue(
              result as never,
            );
            const read = () =>
              kind === "member"
                ? workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
                    workspace,
                    {
                      first: 1,
                    },
                  )
                : kind === "user"
                  ? userService.getUserConnection({ first: 1 })
                  : kind === "workspace"
                    ? workspaceService.getWorkspaceConnectionByUser(user, {
                        first: 1,
                      })
                    : kind === "session"
                      ? sessionService.getSessionConnectionByUser(
                          Object.assign(persistedEntity(new User()), {
                            id: "other",
                          }),
                          { first: 1 },
                        )
                      : kind === "user-invitation"
                        ? workspaceInvitationService.getWorkspaceInvitationConnectionByUser(
                            user,
                            {
                              first: 1,
                            },
                          )
                        : workspaceInvitationService.getWorkspaceInvitationConnectionByWorkspace(
                            workspace,
                            { first: 1 },
                          );
            await expect(read()).resolves.toEqual({
              ...result,
              edges: result.edges.map((edge) => ({
                ...edge,
                node: omitCredentials(edge.node, [
                  "key",
                  "token",
                  "password",
                  "accessToken",
                  "refreshToken",
                  "idToken",
                ]),
              })),
            });
            node.id = "blocked";
            if (kind === "workspace") {
              await expect(read()).resolves.toEqual({
                ...result,
                edges: result.edges.map((edge) => ({
                  ...edge,
                  node: omitCredentials(edge.node, [
                    "key",
                    "token",
                    "password",
                    "accessToken",
                    "refreshToken",
                    "idToken",
                  ]),
                })),
              });
              expect(ConnectionManager.prototype.find).toHaveBeenLastCalledWith(
                expect.anything(),
                { first: 1 },
                expect.objectContaining({
                  where: expect.objectContaining({ id: expect.anything() }),
                }),
              );
            } else if (kind === "user-invitation") {
              await expect(read()).resolves.toEqual({
                ...result,
                edges: result.edges.map((edge) => ({
                  ...edge,
                  node: omitCredentials(edge.node, [
                    "key",
                    "token",
                    "password",
                    "accessToken",
                    "refreshToken",
                    "idToken",
                  ]),
                })),
              });
              expect(ConnectionManager.prototype.find).toHaveBeenLastCalledWith(
                expect.anything(),
                { first: 1 },
                expect.objectContaining({
                  where: expect.objectContaining({
                    email: user.email.toLowerCase(),
                    status: "pending",
                  }),
                }),
              );
            } else {
              await expect(read()).rejects.toThrow(ForbiddenException);
            }
            expect(result.edges).toHaveLength(1);
          },
        );
      },
    );
    it.each(
      (
        [
          "user",
          "workspace",
          "member",
          "invitation",
          "user-key",
          "member-key",
        ] as const
      ).filter((_row, index) => index === 0),
    )("checks proposed %s fields before creation", async (kind) => {
      await withIdentity(
        async ({
          em,
          user,
          workspace,
          workspaceMemberService,
          workspaceInvitationService,
          workspaceService,
          userService,
          userApiKeyService,
          workspaceApiKeyService,
        }) => {
          em.findOne.mockResolvedValue(null);
          const create = () =>
            kind === "user"
              ? userService.createUser({
                  name: "blocked",
                  email: "new@example.com",
                  password: "valid-password",
                })
              : kind === "workspace"
                ? workspaceService.createWorkspace(user, {
                    name: "blocked",
                    slug: "blocked",
                  })
                : kind === "member"
                  ? workspaceMemberService.addWorkspaceMember(
                      workspace,
                      Object.assign(persistedEntity(new User()), {
                        id: "invitee",
                        name: "blocked",
                        email: "new@example.com",
                      }),
                    )
                  : kind === "invitation"
                    ? workspaceInvitationService.createWorkspaceInvitation(
                        workspace,
                        user,
                        {
                          email: "blocked@example.com",
                        },
                      )
                    : kind === "user-key"
                      ? userApiKeyService.createUserApiKey(user, {
                          name: "blocked",
                        })
                      : workspaceApiKeyService.createWorkspaceApiKey(
                          workspace,
                          {
                            name: "blocked",
                          },
                        );
          await expect(create()).rejects.toThrow(ForbiddenException);
          expect(em.persist).not.toHaveBeenCalled();
        },
      );
    });
  });
});
