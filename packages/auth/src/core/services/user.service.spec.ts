import { EntityManager, ref } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { expectTypeOf, type Mocked } from "vitest";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withIdentity } from "../../../test/fixtures/conditional-authorization.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import type { CreateUserOptions } from "../../admin/interfaces/create-user-options.interface.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import type { ApiKeyObject } from "../../api-key/objects/api-key.object.js";
import { UserApiKey } from "../../api-key/objects/user-api-key.object.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { DEFAULT_USER_PERMISSIONS } from "../constants/user.constants.js";
import { UserConnection } from "../dtos/user.connection.js";
import { Account } from "../entities/account.entity.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { UserService } from "./user.service.js";
import { UserDeletionService } from "./user-deletion.service.js";

// Unit tests freeze and rewind time; keep generated IDs independent of that clock.
vi.mock("sonyflake-js", () => {
  let id = 0n;
  return { Sonyflake: { next: () => ++id } };
});

describe("UserService", () => {
  it("exposes the same default and configured password limits used for administrative writes", () => {
    expect(createService().service.getPasswordPolicy()).toEqual({
      minLength: 8,
      maxLength: 128,
    });
    expect(
      createService(
        true,
        {},
        { minPasswordLength: 6, maxPasswordLength: 16 },
      ).service.getPasswordPolicy(),
    ).toEqual({ minLength: 6, maxLength: 16 });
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
  it("finishes password hashing before acquiring a transaction", async () => {
    const { service, em, hash } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "user" });
    let resolveHash!: (value: string) => void;
    hash.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveHash = resolve;
      }),
    );
    const pending = service.setUserPassword(user, "new-password");
    await vi.waitFor(() => {
      expect(hash).toHaveBeenCalledOnce();
    });
    expect(em.transactional).not.toHaveBeenCalled();
    resolveHash("new-hash");
    await pending;
    expect(em.transactional).toHaveBeenCalledOnce();
    em.transactional.mockClear();
    hash.mockRejectedValueOnce(new Error("Hash failed"));
    await expect(service.setUserPassword(user, "new-password")).rejects.toThrow(
      "Hash failed",
    );
    expect(em.transactional).not.toHaveBeenCalled();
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
  it.each(["roles", "permissions"] as const)(
    "refreshes own %s and abilities only after persistence succeeds",
    async (field) => {
      const { service, em } = createService(true, {
        permissions: ["user:delete"],
        roles: { admin: ["user:delete"], user: [] },
      });
      const current = Object.assign(persistedEntity(new User()), {
        id: "self",
        roles: field === "roles" ? ["admin"] : ["user"],
        permissions: field === "permissions" ? ["user:delete"] : [],
      });
      const stored =
        field === "permissions"
          ? current
          : Object.assign(persistedEntity(new User()), current);
      em.findOne.mockResolvedValue(stored);
      mockRlsContext(em).variables = {
        "app.auth.user.id": current.id,
        "app.auth.workspace.id": "",
        "app.selected.workspace.id": "",
        "app.auth.workspace_member.id": "",
      };
      await RequestContext.run(
        async () => {
          const ability = new AuthAbility([
            { action: "delete", subject: User },
          ]);
          RequestContext.set(User, current);
          RequestContext.set(AuthAbility, ability);
          const update = () =>
            field === "roles"
              ? service.setUserRoles(stored.id, ["user"])
              : service.setUserPermissions(stored.id, []);
          em.flush.mockRejectedValueOnce(new Error("Commit failed"));
          await expect(update()).rejects.toThrow("Commit failed");
          expect(RequestContext.get(User)).toBe(current);
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          expect(em.setSessionContext).not.toHaveBeenCalled();
          expect(stored[field]).toEqual(
            field === "roles" ? ["admin"] : ["user:delete"],
          );
          await update();
          expect(RequestContext.get(User)).toBe(stored);
          expect(RequestContext.get(AuthAbility)?.can("delete", User)).toBe(
            false,
          );
          expect(em.setSessionContext).not.toHaveBeenCalled();
        },
        { type: "test" },
      );
    },
  );
  it.each(["entity", "id"] as const)(
    "refreshes profile-dependent abilities after an own %s update commits, restoring fields on failure",
    async (target) => {
      const { service, em } = createService(true, {
        buildAbility: ({ builder: { cannot }, user }) => {
          if (!user) {
            return;
          }
          if (!user.emailVerified) {
            cannot("delete", User);
          }
        },
      });
      const previous = {
        email: "original@example.com",
        emailVerified: true,
        image: "avatar.png",
        name: "Original",
      };
      const current = Object.assign(persistedEntity(new User()), {
        id: "self",
        roles: ["admin"],
        permissions: [],
        ...previous,
      });
      const stored =
        target === "entity"
          ? current
          : Object.assign(persistedEntity(new User()), current);
      em.findOne.mockResolvedValue(stored);
      await RequestContext.run(
        async () => {
          const ability = new AuthAbility([
            { action: "delete", subject: User },
          ]);
          RequestContext.set(User, current);
          RequestContext.set(AuthAbility, ability);
          const input = {
            email: "updated@example.com",
            emailVerified: false,
            image: null,
            name: "Updated",
          };
          const update = () =>
            service.updateUser(target === "entity" ? stored : stored.id, input);
          em.flush.mockRejectedValueOnce(new Error("Commit failed"));
          await expect(update()).rejects.toThrow("Commit failed");
          expect.soft(stored).toMatchObject(previous);
          expect(RequestContext.get(User)).toBe(current);
          expect(RequestContext.get(AuthAbility)).toBe(ability);
          em.flush.mockImplementationOnce(() => {
            expect(RequestContext.get(AuthAbility)).toBe(ability);
            return Promise.resolve();
          });
          await update();
          expect(RequestContext.get(User)).toBe(stored);
          expect(stored).toMatchObject(input);
          expect(RequestContext.get(AuthAbility)?.can("delete", User)).toBe(
            false,
          );
        },
        { type: "test" },
      );
    },
  );
  it("keeps the caller's identity when updating another user inside a transaction", async () => {
    const { service, em } = createService();
    const current = Object.assign(persistedEntity(new User()), { id: "self" });
    const other = Object.assign(persistedEntity(new User()), {
      id: "other",
      emailVerified: true,
    });
    em.isInTransaction.mockReturnValue(true);
    await RequestContext.run(
      async () => {
        const ability = new AuthAbility([{ action: "update", subject: User }]);
        RequestContext.set(User, current);
        RequestContext.set(AuthAbility, ability);
        await service.updateUser(other, { emailVerified: false });
        expect(other.emailVerified).toBe(false);
        expect(RequestContext.get(User)).toBe(current);
        expect(RequestContext.get(AuthAbility)).toBe(ability);
      },
      { type: "test" },
    );
  });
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
  it("does not expose unmapped data in create-user options", () => {
    expectTypeOf<
      Extract<keyof CreateUserOptions, "data">
    >().toEqualTypeOf<never>();
  });
  it("loads mutation targets by ID without requiring user:read and preserves RLS", async () => {
    const { service, em, authorization } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "target" });
    em.findOne.mockResolvedValue(user);
    const session = mockRlsContext(em);
    await service.updateUser(user.id, { name: "Updated" });
    await service.setUserRoles(user.id, ["user"]);
    await service.setUserPermissions(user.id, []);
    expect(em.findOne).toHaveBeenCalledWith(
      User,
      { id: user.id },
      { refresh: true },
    );
    expect(authorization.authorize).not.toHaveBeenCalledWith("read", User);
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(session);
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    em.findOne.mockClear();
    await expect(
      service.updateUser(user.id, { name: "Denied" }),
    ).rejects.toThrow(ForbiddenException);
    expect(em.findOne).not.toHaveBeenCalled();
  });
  it("checks direct and inherited grants before mutation or hashing", async () => {
    const { service, authorization, em, hash } = createService(true, {
      defaultRole: "reader",
      permissions: ["user:read", "user:delete"],
      roles: { reader: ["user:read"], administrator: ["user:delete"] },
    });
    const user = Object.assign(persistedEntity(new User()), {
      roles: ["reader"],
      permissions: [],
    });
    const assertGrant = vi.mocked(authorization.assertCanGrantPermissions);
    assertGrant.mockImplementation(() => {
      throw new ForbiddenException("grant denied");
    });
    await expect(
      service.setUserPermissions(user, ["user:delete"]),
    ).rejects.toThrow("grant denied");
    expect(assertGrant).toHaveBeenLastCalledWith(expect.anything(), "user", [
      "user:delete",
    ]);
    await expect(service.setUserRoles(user, "administrator")).rejects.toThrow(
      "grant denied",
    );
    expect(assertGrant).toHaveBeenLastCalledWith(expect.anything(), "user", [
      "user:delete",
    ]);
    await expect(
      service.createUser({
        name: "New",
        email: "new@example.com",
        password: "password",
        permissions: ["user:delete"],
      }),
    ).rejects.toThrow("grant denied");
    expect(assertGrant).toHaveBeenLastCalledWith(expect.anything(), "user", [
      "user:read",
      "user:delete",
    ]);
    expect(user.roles).toEqual(["reader"]);
    expect(user.permissions).toEqual([]);
    expect(em.flush).not.toHaveBeenCalled();
    expect(em.create).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
  });
  it("paginates users with list authorization and the request RLS context", async () => {
    const { service, em, authorization } = createService();
    const context = mockRlsContext(em);
    const connection = { edges: [], pageInfo: {} };
    const find = vi
      .spyOn(ConnectionManager.prototype, "find")
      .mockResolvedValue(connection as never);
    try {
      const args = { first: 10 };
      await expect(service.getUserConnection(args)).resolves.toBe(connection);
      expect(authorization.authorize).toHaveBeenCalledWith("read", User);
      expect(find).toHaveBeenCalledExactlyOnceWith(UserConnection, args);
      expect(em.fork).not.toHaveBeenCalled();
      expect(em.getSessionContext()).toEqual(context);
      find.mockClear();
      vi.mocked(authorization.authorize).mockImplementation(() => {
        throw new ForbiddenException();
      });
      await expect(service.getUserConnection(args)).rejects.toThrow(
        ForbiddenException,
      );
      expect(find).not.toHaveBeenCalled();
    } finally {
      find.mockRestore();
    }
  });

  it.each(["roles", "permissions"] as const)(
    "checks initial %s with its own grant-setting action",
    async (field) => {
      const action = `set-${field}`;
      const otherAction = field === "roles" ? "set-permissions" : "set-roles";
      for (const denyInstance of [false, true]) {
        const { service, authorization, em } = createService();
        authorization.authorize.mockRestore();
        const ability = new AuthAbility(
          denyInstance
            ? [
                { action: "create", subject: User },
                { action, subject: User },
                {
                  action,
                  subject: User,
                  inverted: true,
                  conditions: { email: "alice@example.com" },
                },
              ]
            : [{ action: "create", subject: User }],
        );
        const canSpy = vi.spyOn(ability, "can");
        await RequestContext.run(
          async () => {
            RequestContext.set(AuthAbility, ability);
            await expect(
              service.createUser({
                email: "alice@example.com",
                name: "Alice",
                password: "password",
                ...(field === "roles"
                  ? { roles: ["user"] }
                  : { permissions: ["user:read"] }),
              }),
            ).rejects.toThrow(ForbiddenException);
          },
          { type: "test" },
        );
        expect(canSpy).toHaveBeenCalledWith(action, User);
        expect(canSpy).not.toHaveBeenCalledWith(otherAction, User);
        expect(em.persist).not.toHaveBeenCalled();
      }
    },
  );
  it("creates a user and credential account with the configured hasher", async () => {
    const { em, hash, service } = createService();
    hash.mockResolvedValue("hashed-password");
    const user = await service.createUser({
      email: " Alice@Example.com ",
      name: "Alice",
      password: "password",
      permissions: ["user:read"],
    });
    expect(hash).toHaveBeenCalledWith("password");
    expect(em.create).toHaveBeenNthCalledWith(
      1,
      User,
      expect.objectContaining({
        email: "alice@example.com",
        emailVerified: false,
        name: "Alice",
        permissions: ["user:read"],
      }),
    );
    expect(em.create).toHaveBeenNthCalledWith(
      2,
      Account,
      expect.objectContaining({
        issuer: "local:credential",
        password: "hashed-password",
        providerId: "credential",
      }),
    );
    expect(em.persist).toHaveBeenCalledTimes(2);
    expect(em.flush).toHaveBeenCalledTimes(2);
    expect(user.email).toBe("alice@example.com");
  });
  it("flushes a database-generated user id before creating the credential account", async () => {
    const { em, hash, service } = createService();
    hash.mockResolvedValue("hashed-password");
    em.create.mockImplementation((Entity, input) => {
      if (Entity !== User && Entity !== Account) {
        throw new Error("Unexpected entity in credential user creation");
      }
      const entity = Object.assign(
        Entity === User
          ? persistedEntity(new User())
          : persistedEntity(new Account()),
        input,
      );
      if (Entity === User) {
        Reflect.deleteProperty(entity, "id");
      }
      return entity;
    });
    em.flush.mockImplementationOnce(() => {
      const user = em.create.mock.results[0]?.value as User;
      user.id = "generated-user-id";
      return Promise.resolve();
    });
    await service.createUser({
      email: "alice@example.com",
      name: "Alice",
      password: "password",
    });
    expect(em.create).toHaveBeenNthCalledWith(
      2,
      Account,
      expect.objectContaining({
        accountId: "generated-user-id",
        user: expect.objectContaining({ id: "generated-user-id" }),
      }),
    );
  });
  it("uses the configured default user role", async () => {
    const { em, hash, service } = createService(true, {
      defaultRole: "customer",
      permissions: [],
      roles: { customer: [] },
    });
    hash.mockResolvedValue("hashed-password");
    await service.createUser({
      email: "alice@example.com",
      name: "Alice",
      password: "password",
    });
    expect(em.create).toHaveBeenNthCalledWith(
      1,
      User,
      expect.objectContaining({ roles: ["customer"] }),
    );
    expect(
      service.getEffectiveUserPermissions(
        Object.assign(persistedEntity(new User()), { roles: undefined }),
      ),
    ).toEqual([]);
  });
  it("gets and updates configured user entities", async () => {
    const { authorization, em, service } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    em.findOne.mockResolvedValue(user);
    await expect(service.getUser("user-1")).resolves.toBe(user);
    await expect(service.updateUser(user, { name: "Renamed" })).resolves.toBe(
      user,
    );
    await expect(service.setUserPermissions(user, ["user:read"])).resolves.toBe(
      user,
    );
    expect(em.findOne).toHaveBeenCalledWith(User, { id: "user-1" });
    expect(em.assign).toHaveBeenCalledWith(user, { name: "Renamed" });
    expect(user.permissions).toEqual(["user:read"]);
    expect(authorization.authorize).toHaveBeenCalledWith("read", User);
    expect(authorization.authorize).toHaveBeenCalledWith("update", user);
    await expect(
      service.updateUser(user, { roles: ["admin"] } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it("normalizes email addresses when updating a user", async () => {
    const { authorization, em, service } = createService();
    const user = Object.assign(persistedEntity(new User()), {
      email: "old@example.com",
    });
    await service.updateUser(user, { email: " New@Example.com " });
    expect(em.assign).toHaveBeenCalledWith(user, {
      email: "new@example.com",
    });
    expect(user.email).toBe("new@example.com");
    expect(authorization.authorize).toHaveBeenCalledWith("set-email", user);
  });
  it("ignores omitted DTO fields without requiring email permission or clearing profile values", async () => {
    const { authorization, em, service } = createService();
    const user = Object.assign(persistedEntity(new User()), {
      name: "Original",
      email: "original@example.com",
      emailVerified: true,
      image: "avatar.png",
    });
    await service.updateUser(user, {
      name: "Renamed",
      email: undefined,
      emailVerified: undefined,
      image: undefined,
    });
    expect(em.assign).toHaveBeenLastCalledWith(user, { name: "Renamed" });
    expect(user.email).toBe("original@example.com");
    expect(user.emailVerified).toBe(true);
    expect(user.image).toBe("avatar.png");
    expect(authorization.authorize).not.toHaveBeenCalledWith("set-email", user);
    await service.updateUser(user, { name: undefined, image: null });
    expect(em.assign).toHaveBeenLastCalledWith(user, { image: null });
    expect(user.name).toBe("Renamed");
    expect(user.image).toBeNull();
  });
  it("only updates documented user fields", async () => {
    const { em, service } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    for (const field of ["id", "createdAt", "banned", "locale"]) {
      await expect(
        service.updateUser(user, { [field]: "overwritten" }),
      ).rejects.toThrow(`User update contains unsupported fields: ${field}`);
    }
    expect(user.id).toBe("user-1");
    expect(em.assign).not.toHaveBeenCalled();
  });
  it("requires set-email permission when changing email verification", async () => {
    const { authorization, service } = createService();
    const user = Object.assign(persistedEntity(new User()), {
      emailVerified: false,
    });
    await service.updateUser(user, { emailVerified: true });
    expect(authorization.authorize).toHaveBeenCalledWith("set-email", user);
  });
  it("stores configured permission casing and compares grants exactly", async () => {
    const { service } = createService(true, {
      permissions: ["User:READ", "user:read"],
      roles: { user: [] },
    });
    const user = persistedEntity(new User());
    await service.setUserPermissions(user, ["User:READ"]);
    expect(user.permissions).toEqual(["User:READ"]);
    expect(
      service.hasPermissions(user, { permissions: { User: ["READ"] } }),
    ).toBe(true);
    expect(
      service.hasPermissions(user, { permissions: { user: ["read"] } }),
    ).toBe(false);
    await expect(
      service.setUserPermissions(user, ["User:read"]),
    ).rejects.toThrow("contains unknown permissions: User:read");
  });
  it("validates direct user permissions against the configured catalog", async () => {
    const { em, hash, service } = createService();
    hash.mockResolvedValue("hashed-password");
    await expect(
      service.createUser({
        email: "invalid@example.com",
        name: "Invalid",
        password: "password",
        permissions: ["workspace:update"],
      }),
    ).rejects.toThrow("User contains unknown permissions: workspace:update");
    expect(em.create).not.toHaveBeenCalled();
    const user = persistedEntity(new User());
    await expect(
      service.setUserPermissions(user, ["user:read", "user:read"]),
    ).rejects.toThrow("User contains duplicate permissions: user:read");
    await expect(service.setUserPermissions(user, ["user:read"])).resolves.toBe(
      user,
    );
    expect(user.permissions).toEqual(["user:read"]);
  });
  it("gets a configured user by normalized email", async () => {
    const { em, service } = createService();
    const user = Object.assign(persistedEntity(new User()), {
      email: "alice@example.com",
      id: "user-1",
    });
    em.findOne.mockResolvedValue(user);
    await expect(service.getUserByEmail(" Alice@Example.com ")).resolves.toBe(
      user,
    );
    expect(em.findOne).toHaveBeenCalledWith(User, {
      email: "alice@example.com",
    });
  });
  it("lists configured roles and assigns only known roles", async () => {
    const { service } = createService(true, {
      permissions: [
        "user:create",
        "user:set-roles",
        "user:read",
        "user:delete",
      ],
      roles: {
        admin: ["user:create", "user:set-roles"],
        auditor: ["user:read"],
        user: [],
      },
    });
    const user = Object.assign(persistedEntity(new User()), {
      permissions: ["session:read"],
      roles: ["user"],
    });
    expect(service.listRoles()).toEqual([
      { role: "admin", grantable: true },
      { role: "user", grantable: true },
      { role: "auditor", grantable: true },
    ]);
    expect(service.listPermissions()).toEqual(
      DEFAULT_USER_PERMISSIONS.map((permission) => ({
        permission,
        grantable: true,
      })),
    );
    await expect(service.setUserRoles(user, ["auditor", "user"])).resolves.toBe(
      user,
    );
    expect(user.roles).toEqual(["auditor", "user"]);
    expect(service.getEffectiveUserPermissions(user)).toEqual([
      "user:read",
      "workspace:create",
      "session:read",
    ]);
    await expect(
      service.setUserRoles(user, ["unknown"]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it("keeps all role and permission options while marking grant availability", () => {
    const { service, authorization } = createService(true, {
      permissions: ["user:read", "user:delete"],
      roles: {
        reader: ["user:read"],
        admin: ["user:read", "user:delete"],
        user: [],
      },
    });
    vi.mocked(authorization.canGrantPermissions).mockImplementation(
      (_options, _scope, permissions) =>
        permissions.every((permission) => permission === "user:read"),
    );
    expect(service.listRoles()).toEqual([
      { role: "admin", grantable: false },
      { role: "user", grantable: false },
      { role: "reader", grantable: true },
    ]);
    expect(service.listPermissions()).toEqual(
      DEFAULT_USER_PERMISSIONS.map((permission) => ({
        permission,
        grantable: permission === "user:read",
      })),
    );
    vi.mocked(authorization.authorize).mockImplementation(() => {
      throw new ForbiddenException();
    });
    expect(() => service.listRoles()).toThrow(ForbiddenException);
    expect(() => service.listPermissions()).toThrow(ForbiddenException);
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
  it("sets an existing credential password or creates the account", async () => {
    const { em, hash, service } = createService();
    const user = Object.assign(persistedEntity(new User()), { id: "user-1" });
    const account = Object.assign(persistedEntity(new Account()), {
      password: "old-hash",
    });
    hash.mockResolvedValueOnce("new-hash").mockResolvedValueOnce("first-hash");
    em.findOne.mockResolvedValueOnce(account).mockResolvedValueOnce(null);
    await service.setUserPassword(user, "new-password");
    expect(account.password).toBe("new-hash");
    await service.setUserPassword(user, "first-password");
    expect(em.create).toHaveBeenLastCalledWith(
      Account,
      expect.objectContaining({
        issuer: "local:credential",
        password: "first-hash",
        providerId: "credential",
        user: expect.objectContaining({ id: "user-1" }),
      }),
    );
  });
  it("accepts shorter passwords only when the configured minimum permits them", async () => {
    const { hash, service } = createService(true, {}, { minPasswordLength: 6 });
    const user = persistedEntity(new User());
    hash.mockResolvedValue("password-hash");
    await service.createUser({
      email: "alice@example.com",
      name: "Alice",
      password: "123456",
    });
    await service.setUserPassword(user, "123456");
    expect(hash).toHaveBeenCalledTimes(2);
    expect(hash).toHaveBeenLastCalledWith("123456");
    await expect(service.setUserPassword(user, "12345")).rejects.toThrow(
      "Password must contain at least 6 characters",
    );
    expect(hash).toHaveBeenCalledTimes(2);
    const defaults = createService();
    await expect(
      defaults.service.setUserPassword(user, "123456"),
    ).rejects.toThrow("Password must contain at least 8 characters");
    expect(defaults.hash).not.toHaveBeenCalled();
  });
  it("enforces the configured password length before hashing", async () => {
    const { hash, service } = createService(
      true,
      {},
      { maxPasswordLength: 16, minPasswordLength: 12 },
    );
    const user = persistedEntity(new User());
    await expect(
      service.createUser({
        email: "alice@example.com",
        name: "Alice",
        password: "too-short",
      }),
    ).rejects.toThrow("Password must contain at least 12 characters");
    await expect(
      service.setUserPassword(user, "password-that-is-too-long"),
    ).rejects.toThrow("Password must contain at most 16 characters");
    expect(hash).not.toHaveBeenCalled();
  });
  it("uses HashService when no Better Auth password override is configured", async () => {
    const { hashServiceHash, service } = createService(false);
    hashServiceHash.mockResolvedValue("hash-service-password");
    await service.createUser({
      email: "alice@example.com",
      name: "Alice",
      password: "password",
    });
    expect(hashServiceHash).toHaveBeenCalledWith("password");
  });
  it("checks flattened permissions without an admin plugin", () => {
    const { service } = createService();
    const user = Object.assign(persistedEntity(new User()), {
      permissions: ["user:read", "session:revoke"],
    });
    expect(
      service.hasPermissions(user, {
        permissions: { session: ["revoke"], user: ["read"] },
      }),
    ).toBe(true);
    expect(
      service.hasPermissions(user, {
        permissions: { user: ["delete"] },
      }),
    ).toBe(false);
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

/**
 * Returns test service and its mocked dependencies.
 * @param useCustomHash - Whether to use the fixture's custom password hash.
 * @param user - User role and permission configuration for the fixture.
 * @param emailAndPassword - Email and password authentication options.
 * @returns Test service and its mocked dependencies.
 */
function createService(
  useCustomHash = true,
  user: NonNullable<AuthModuleOptions["user"]> &
    Pick<AuthModuleOptions, "buildAbility"> = {},
  emailAndPassword: NonNullable<AuthModuleOptions["emailAndPassword"]> = {},
) {
  const em = {
    setSessionContext: vi.fn(),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext:
      vi.fn<() => import("@mikro-orm/core").SessionContext | undefined>(),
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
  const hash = vi.fn();
  const hashServiceHash = vi.fn();
  const hashService = {
    hash: hashServiceHash,
  } as unknown as HashService;
  const options = {
    workspace: { enabled: true },
    emailAndPassword: {
      ...emailAndPassword,
      password: {
        ...emailAndPassword.password,
        ...(useCustomHash ? { hash } : {}),
      },
    },
    user,
    buildAbility: user.buildAbility,
    session: { expiresIn: 3600 },
  } as unknown as AuthModuleOptions;
  const authorization = mockAuthorization();
  const userDeletionService = {
    deleteUser: vi.fn(),
  } as unknown as Mocked<UserDeletionService>;
  return {
    authorization,
    em,
    options,
    hash,
    hashServiceHash,
    userDeletionService,
    service: new UserService(
      em,
      withAuthTestFeatures(options),
      hashService,
      userDeletionService,
      createTestAuthContext(em, withAuthTestFeatures(options)),
    ),
  };
}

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
