import { EntityManager, ref, type SessionContext } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { Mocked } from "vitest";

import { createTestAdminUserService } from "../../../test/fixtures/management-services.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import type { ApiKeyObject } from "../../api-key/dtos/api-key.object.js";
import { UserApiKey } from "../../api-key/dtos/user-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import * as assertCanGrantPermissionsUtil from "../../common/utils/assert-can-grant-permissions.util.js";
import * as authorizeUtil from "../../common/utils/authorize.util.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import type { SessionService } from "../../core/services/session.service.js";
import type { UserDeletionService } from "../../core/services/user-deletion.service.js";
import * as assertCurrentSessionUtil from "../../core/utils/assert-current-session.util.js";
import * as assertCurrentUserUtil from "../../core/utils/assert-current-user.util.js";
import { resolveAuthModuleOptions } from "../../core/utils/resolve-auth-module-options.util.js";

// Unit tests freeze and rewind time; keep generated IDs independent of that clock.
vi.mock("sonyflake-js", () => {
  let id = 0n;
  return { Sonyflake: { next: () => ++id } };
});

/**
 * Creates an AdminUserService moderation harness with local persistence and context spies.
 * @param user - Optional user role, permission, and ability configuration.
 * @returns Service under test and mocked dependencies.
 */
function createService(
  user: NonNullable<AuthModuleOptions["user"]> &
    Pick<AuthModuleOptions, "buildAbility"> = {},
) {
  let sessionContext: SessionContext | undefined;
  const em = {
    setSessionContext: vi.fn((next: SessionContext) => {
      sessionContext = next;
    }),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext: vi.fn(() => sessionContext),
    isInTransaction: vi.fn(() => false),
    fork: vi.fn(),
    assign: vi.fn((entity, input) => Object.assign(entity, input)),
    create: vi.fn((Entity, input) => Object.assign(new Entity(), input)),
    find: vi.fn(),
    findOne: vi.fn(),
    flush: vi.fn(),
    nativeDelete: vi.fn(),
    nativeUpdate: vi.fn(),
    persist: vi.fn(),
    remove: vi.fn(),
    transactional: vi.fn(),
  } as unknown as Mocked<EntityManager>;
  em.persist.mockReturnValue(em);
  em.remove.mockReturnValue(em);
  em.transactional.mockImplementation(async (callback) => await callback(em));

  const options = resolveAuthModuleOptions(
    {
      features: { admin: true, workspace: true },
      secret:
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",

      user,
      buildAbility: user.buildAbility,
      session: { expiresIn: 3600 },
    },
    { get: () => undefined } as never,
  );
  const authorization = {
    authorize: vi
      .spyOn(authorizeUtil, "authorize")
      .mockImplementation(() => undefined),
    assertCanGrantPermissions: vi
      .spyOn(assertCanGrantPermissionsUtil, "assertCanGrantPermissions")
      .mockImplementation(() => undefined),
    assertCurrentUser: vi
      .spyOn(assertCurrentUserUtil, "assertCurrentUser")
      .mockImplementation(() => undefined),
    assertCurrentSession: vi
      .spyOn(assertCurrentSessionUtil, "assertCurrentSession")
      .mockImplementation(() => undefined),
  };
  const userDeletionService = {
    deleteUser: vi.fn(),
  } as unknown as Mocked<UserDeletionService>;
  const sessionService = {
    setSessionCookie: vi.fn().mockResolvedValue(undefined),
  } as unknown as Mocked<SessionService>;
  const authContextService = new AuthContextService(
    testRepositories(em).workspace,
    testRepositories(em).session,
    testRepositories(em).user,
    testRepositories(em).workspaceMember,
    em,
    options,
  );

  return {
    authContextService,
    authorization,
    em,
    sessionService,
    userDeletionService,
    enableRlsContext() {
      sessionContext = {
        role: "authenticated",
        variables: {
          "app.auth.user.id": "self",
          "app.auth.workspace.id": "",
          "app.selected.workspace.id": "",
          "app.auth.workspace_member.id": "",
        },
      };
      return sessionContext;
    },
    service: createTestAdminUserService(
      em,
      options,
      {} as HashService,
      userDeletionService,
      authContextService,
      sessionService,
    ),
  };
}

describe("AdminUserService moderation and impersonation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records the final API-key use atomically before self-ban clears authentication", async () => {
    const { service, em } = createService();
    const user = Object.assign(new User(), {
      id: "self",
      banned: false,
    });
    const key = Object.assign(new UserApiKey(new ApiKey()), {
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
          undefined,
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
      const user = Object.assign(new User(), {
        id: "target",
        banned: false,
        banReason: null,
        banExpiresAt: null,
      });
      const current =
        target === "self"
          ? user
          : Object.assign(new User(), { id: "impersonated" });
      const session = Object.assign(new Session(), {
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
    const { em, service, enableRlsContext } = createService({
      buildAbility: ({ builder: { cannot }, user }) => {
        if (!user) {
          return;
        }
        if (!user.banned) {
          cannot("delete", User);
        }
      },
    });
    const session = enableRlsContext();
    const previous = {
      banned: true,
      banReason: "Expired",
      banExpiresAt: new Date(0),
    };
    const user = Object.assign(new User(), {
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

  it("resolves administration targets by ID with action permissions, not user:read", async () => {
    const { em, service, authorization } = createService();
    const user = Object.assign(new User(), { id: "user-1" });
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
    authorization.authorize.mockImplementation(() => {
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
    const user = Object.assign(new User(), { id: "user-1", banned: false });
    em.nativeDelete.mockResolvedValue(1);
    await service.banUser(user, {
      banExpiresIn: 3600,
      banReason: "abuse",
    });
    expect(user.banned).toBe(true);
    expect(user.banReason).toBe("abuse");
    expect(user.banExpiresAt).toEqual(new Date("2026-09-02T01:00:00Z"));
    expect(em.nativeDelete).toHaveBeenCalledTimes(1);
    expect(em.nativeDelete).toHaveBeenCalledWith(
      Session,
      {
        $or: [{ user: user.id }, { impersonatedBy: user }],
      },
      undefined,
    );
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
      const user = Object.assign(new User(), { banned: false });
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
    const administrator = Object.assign(new User(), {
      id: "admin-1",
      roles: ["admin"],
    });
    const user = Object.assign(new User(), { id: "user-1" });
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

  it("adopts impersonation and restored sessions before writing browser cookies", async () => {
    const { service, authContextService, sessionService } = createService();
    const administrator = Object.assign(new User(), {
      id: "admin",
      roles: ["admin"],
    });
    const target = Object.assign(new User(), { id: "target" });
    const session = Object.assign(new Session(), { token: "impersonated" });
    const restored = Object.assign(new Session(), { token: "restored" });

    const impersonateSpy = vi
      .spyOn(service, "impersonateUser")
      .mockResolvedValue({ user: target, session });
    const stopSpy = vi
      .spyOn(service, "stopImpersonating")
      .mockResolvedValue({ user: administrator, session: restored });
    const adoptSpy = vi
      .spyOn(authContextService, "adoptSession")
      .mockImplementation((token) => {
        const currentUser = token === session.token ? target : administrator;
        RequestContext.set(User, currentUser);
        RequestContext.set(
          Session,
          token === session.token ? session : restored,
        );
        return Promise.resolve(currentUser);
      });
    sessionService.setSessionCookie.mockImplementation((token) => {
      expect(RequestContext.get(Session)?.token).toBe(token);
      expect(adoptSpy).toHaveBeenCalledTimes(token === session.token ? 1 : 2);
      return Promise.resolve();
    });

    await RequestContext.run(
      async () => {
        await expect(service.impersonateUserSession(target.id)).rejects.toThrow(
          "A user identity is required",
        );
        RequestContext.set(User, administrator);
        await expect(service.impersonateUserSession(target.id)).resolves.toBe(
          target,
        );
        expect(impersonateSpy).toHaveBeenCalledWith(
          administrator,
          target.id,
          {},
        );
        await expect(service.stopImpersonatingSession()).resolves.toBe(
          administrator,
        );
        expect(stopSpy).toHaveBeenCalledWith(session, {});
        expect(RequestContext.get(User)).toBe(administrator);
        expect(sessionService.setSessionCookie).toHaveBeenNthCalledWith(
          1,
          session.token,
        );
        expect(sessionService.setSessionCookie).toHaveBeenNthCalledWith(
          2,
          restored.token,
        );
      },
      { type: "test" },
    );
  });

  it("rejects session-adopting impersonation in active transactions or missing sessions", async () => {
    const { service, authContextService, sessionService, em } = createService();
    const impersonateSpy = vi.spyOn(service, "impersonateUser");
    const stopSpy = vi.spyOn(service, "stopImpersonating");
    const adoptSpy = vi.spyOn(authContextService, "adoptSession");

    await expect(service.stopImpersonatingSession()).rejects.toThrow(
      "A user session is required",
    );
    expect(stopSpy).not.toHaveBeenCalled();

    stopSpy.mockResolvedValueOnce(null);
    await RequestContext.run(
      async () => {
        RequestContext.set(Session, new Session());
        await expect(service.stopImpersonatingSession()).resolves.toBeNull();
      },
      { type: "test" },
    );
    expect(adoptSpy).not.toHaveBeenCalled();
    expect(sessionService.setSessionCookie).not.toHaveBeenCalled();

    em.isInTransaction.mockReturnValue(true);
    await expect(service.impersonateUserSession("other")).rejects.toThrow(
      "outside an active transaction",
    );
    await expect(service.stopImpersonatingSession()).rejects.toThrow(
      "outside an active transaction",
    );
    expect(impersonateSpy).not.toHaveBeenCalled();
  });

  it("checks the scoped ability when impersonating an administrator", async () => {
    const { authorization, service } = createService();
    const target = Object.assign(new User(), {
      roles: ["admin"],
    });
    const administrator = Object.assign(new User(), {
      roles: ["admin"],
    });
    authorization.authorize.mockImplementation((action) => {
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
    const administrator = Object.assign(new User(), {
      banned: true,
      banExpiresAt: null,
      id: "admin-1",
    });
    const user = Object.assign(new User(), { id: "user-1" });
    const impersonation = await service.impersonateUser(
      Object.assign(new User(), {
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
    const administrator = Object.assign(new User(), {
      id: "admin-1",
      roles: ["admin"],
    });
    const bannedUser = Object.assign(new User(), {
      banned: true,
      id: "user-1",
    });
    await expect(
      service.impersonateUser(administrator, bannedUser),
    ).rejects.toThrow("Banned users cannot be impersonated");
    const session = new Session();
    session.impersonatedBy = null;
    await expect(service.stopImpersonating(session)).resolves.toBeNull();
    session.impersonatedBy = ref(User, administrator);
    em.findOne.mockResolvedValue(null);
    await expect(service.stopImpersonating(session)).resolves.toBeNull();
  });

  it("delegates user deletion and propagates missing-user or unexpected errors", async () => {
    const { service, userDeletionService } = createService();
    const user = Object.assign(new User(), { id: "user-1" });
    userDeletionService.deleteUser.mockResolvedValueOnce(user);
    await expect(service.deleteUser(user)).resolves.toBe(user);
    expect(userDeletionService.deleteUser).toHaveBeenCalledWith("user-1");

    userDeletionService.deleteUser.mockResolvedValueOnce(null);
    await expect(service.deleteUser(user)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    const error = new Error("database unavailable");
    userDeletionService.deleteUser.mockRejectedValueOnce(error);
    await expect(service.deleteUser(user)).rejects.toBe(error);
  });

  it.each(["roles", "permissions", "profile", "ban"] as const)(
    "rejects own %s changes inside an outer transaction before modifying the identity",
    async (field) => {
      const { service, em } = createService();
      const user = Object.assign(new User(), {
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
