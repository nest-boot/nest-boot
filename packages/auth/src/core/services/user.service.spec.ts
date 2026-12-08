import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { createUserServiceTest as createService } from "../../../test/fixtures/user-service.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import type { CreateUserOptions } from "../../admin/interfaces/create-user-options.interface.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { DEFAULT_USER_PERMISSIONS } from "../constants/user.constants.js";
import { UserConnection } from "../dtos/user.connection.js";
import { Account } from "../entities/account.entity.js";
import { User } from "../entities/user.entity.js";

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
});
