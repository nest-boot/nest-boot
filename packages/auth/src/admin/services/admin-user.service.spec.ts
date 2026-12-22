import { EntityManager, type SessionContext } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { expectTypeOf, type Mock, type Mocked } from "vitest";

import { createTestAdminUserService } from "../../../test/fixtures/management-services.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { AuthAbility } from "../../common/auth.ability.js";
import * as assertCanGrantPermissionsUtil from "../../common/utils/assert-can-grant-permissions.util.js";
import * as authorizeUtil from "../../common/utils/authorize.util.js";
import * as canGrantPermissionsUtil from "../../common/utils/can-grant-permissions.util.js";
import * as getAuthAbilityUtil from "../../common/utils/get-auth-ability.util.js";
import { DEFAULT_USER_PERMISSIONS } from "../../core/constants/user.constants.js";
import { Account } from "../../core/entities/account.entity.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import type { UserDeletionService } from "../../core/services/user-deletion.service.js";
import type { CreateUserOptions } from "../interfaces/create-user-options.interface.js";

// Unit tests freeze and rewind time; keep generated IDs independent of that clock.
vi.mock("sonyflake-js", () => {
  let id = 0n;
  return { Sonyflake: { next: () => ++id } };
});

/**
 * Creates a User entity instance for administrative unit tests.
 * @param values - Properties assigned to the entity.
 * @returns Hydrated test user entity.
 */
function createUser(values: Partial<User> = {}): User {
  const user = new User();
  Object.assign(user, values);
  return user;
}

/**
 * Creates an AdminUserService harness with local persistence, hash, and authorization spies.
 * @param useCustomHash - Whether to configure a custom Better Auth password hash callback.
 * @param user - User role, permission, and ability configuration.
 * @param emailAndPassword - Email and password length/hashing configuration.
 * @returns Service under test and mocked dependencies.
 */
function createService(
  useCustomHash = true,
  user: NonNullable<AuthModuleOptions["features"]>["user"] &
    Pick<AuthModuleOptions, "buildAbility"> = {},
  emailAndPassword: NonNullable<AuthModuleOptions["emailAndPassword"]> = {},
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

  const hash: Mock = vi.fn();
  const hashServiceHash: Mock = vi.fn();
  const hashService = { hash: hashServiceHash } as unknown as HashService;
  const resolvedOptions = {
    features: {
      user,
      admin: { enabled: true },
      workspace: { enabled: true },
      apiKey: {
        user: { enabled: true },
        workspace: { enabled: true },
        system: { enabled: true },
      },
    },
    emailAndPassword: {
      ...emailAndPassword,
      password: {
        ...emailAndPassword.password,
        ...(useCustomHash ? { hash } : {}),
      },
    },
    buildAbility: user.buildAbility,
    session: { expiresIn: 3600 },
  } as unknown as AuthModuleOptions;
  const authorization = {
    authorize: vi
      .spyOn(authorizeUtil, "authorize")
      .mockImplementation(() => undefined),
    assertCanGrantPermissions: vi
      .spyOn(assertCanGrantPermissionsUtil, "assertCanGrantPermissions")
      .mockImplementation(() => undefined),
    canGrantPermissions: vi
      .spyOn(canGrantPermissionsUtil, "canGrantPermissions")
      .mockReturnValue(true),
    getAuthAbility: vi
      .spyOn(getAuthAbilityUtil, "getAuthAbility")
      .mockReturnValue(new AuthAbility([{ action: "manage", subject: "all" }])),
  };
  const userDeletionService = {
    deleteUser: vi.fn(),
  } as unknown as Mocked<UserDeletionService>;

  return {
    authorization,
    em,
    hash,
    hashServiceHash,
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
      resolvedOptions,
      hashService,
      userDeletionService,
      new AuthContextService(
        testRepositories(em).workspace,
        testRepositories(em).session,
        testRepositories(em).user,
        testRepositories(em).workspaceMember,
        em,
        resolvedOptions,
      ),
    ),
  };
}

describe("AdminUserService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("finishes password hashing before acquiring a transaction", async () => {
    const { service, em, hash } = createService();
    const user = createUser({ id: "user" });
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
      const { service, em, enableRlsContext } = createService(true, {
        permissions: ["admin.user:delete"],
        roles: { admin: ["admin.user:delete"], user: [] },
      });
      const current = createUser({
        id: "self",
        roles: field === "roles" ? ["admin"] : ["user"],
        permissions: field === "permissions" ? ["admin.user:delete"] : [],
      });
      const stored =
        field === "permissions" ? current : createUser({ ...current });
      em.findOne.mockResolvedValue(stored);
      enableRlsContext();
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
            field === "roles" ? ["admin"] : ["admin.user:delete"],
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
      const current = createUser({
        id: "self",
        roles: ["admin"],
        permissions: [],
        ...previous,
      });
      const stored = target === "entity" ? current : createUser({ ...current });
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
    const current = createUser({ id: "self" });
    const other = createUser({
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

  it("loads mutation targets by ID without requiring admin.user:read and preserves RLS", async () => {
    const { service, em, authorization, enableRlsContext } = createService();
    const user = createUser({ id: "target" });
    em.findOne.mockResolvedValue(user);
    const session = enableRlsContext();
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
    authorization.authorize.mockImplementation(() => {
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
      permissions: ["admin.user:read", "admin.user:delete"],
      roles: {
        reader: ["admin.user:read"],
        administrator: ["admin.user:delete"],
      },
    });
    const user = createUser({
      roles: ["reader"],
      permissions: [],
    });
    authorization.assertCanGrantPermissions.mockImplementation(() => {
      throw new ForbiddenException("grant denied");
    });
    await expect(
      service.setUserPermissions(user, ["admin.user:delete"]),
    ).rejects.toThrow("grant denied");
    expect(authorization.assertCanGrantPermissions).toHaveBeenLastCalledWith(
      expect.anything(),
      "user",
      ["admin.user:delete"],
    );
    await expect(service.setUserRoles(user, "administrator")).rejects.toThrow(
      "grant denied",
    );
    expect(authorization.assertCanGrantPermissions).toHaveBeenLastCalledWith(
      expect.anything(),
      "user",
      ["admin.user:delete"],
    );
    await expect(
      service.createUser({
        name: "New",
        email: "new@example.com",
        password: "password",
        permissions: ["admin.user:delete"],
      }),
    ).rejects.toThrow("grant denied");
    expect(authorization.assertCanGrantPermissions).toHaveBeenLastCalledWith(
      expect.anything(),
      "user",
      ["admin.user:read", "admin.user:delete"],
    );
    expect(user.roles).toEqual(["reader"]);
    expect(user.permissions).toEqual([]);
    expect(em.flush).not.toHaveBeenCalled();
    expect(em.create).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
  });

  it.each(["roles", "permissions"] as const)(
    "checks initial %s with its own grant-setting action",
    async (field) => {
      const action = `set-${field}`;
      const otherAction = field === "roles" ? "set-permissions" : "set-roles";
      for (const denyInstance of [false, true]) {
        const { service, authorization, em } = createService();
        authorization.authorize.mockRestore();
        authorization.getAuthAbility.mockRestore();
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
                  : { permissions: ["admin.user:read"] }),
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

  it("checks proposed user fields against conditional abilities before creation", async () => {
    const { service, authorization, em, hash } = createService();
    authorization.authorize.mockRestore();
    authorization.getAuthAbility.mockRestore();
    hash.mockResolvedValue("hashed-password");
    await RequestContext.run(
      async () => {
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            { action: "manage", subject: "all" },
            {
              action: "create",
              subject: "User",
              inverted: true,
              conditions: { name: "blocked" },
            },
          ]),
        );
        await expect(
          service.createUser({
            name: "blocked",
            email: "new@example.com",
            password: "valid-password",
          }),
        ).rejects.toThrow(ForbiddenException);
        expect(em.persist).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });

  it("creates a user and credential account with the configured hasher", async () => {
    const { em, hash, service } = createService();
    hash.mockResolvedValue("hashed-password");
    const user = await service.createUser({
      email: " Alice@Example.com ",
      name: "Alice",
      password: "password",
      permissions: ["admin.user:read"],
    });
    expect(hash).toHaveBeenCalledWith("password");
    expect(em.create).toHaveBeenNthCalledWith(
      1,
      User,
      expect.objectContaining({
        email: "alice@example.com",
        emailVerified: false,
        name: "Alice",
        permissions: ["admin.user:read"],
      }),
      undefined,
    );
    expect(em.create).toHaveBeenNthCalledWith(
      2,
      Account,
      expect.objectContaining({
        password: "hashed-password",
        providerId: "credential",
      }),
      undefined,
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
        Entity === User ? new User() : new Account(),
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
      undefined,
    );
  });

  it("uses the configured default user role when creating users", async () => {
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
      undefined,
    );
  });

  it("updates mutable profile fields, normalizes emails, and rejects unsupported fields", async () => {
    const { authorization, em, service } = createService();
    const user = createUser({
      id: "user-1",
      name: "Original",
      email: "original@example.com",
      emailVerified: true,
      image: "avatar.png",
    });

    await expect(
      service.updateUser(user, {
        name: "Renamed",
        email: undefined,
        emailVerified: undefined,
        image: undefined,
      }),
    ).resolves.toBe(user);
    expect(em.assign).toHaveBeenLastCalledWith(
      user,
      { name: "Renamed" },
      undefined,
    );
    expect(user.email).toBe("original@example.com");
    expect(authorization.authorize).toHaveBeenCalledWith("update", user);
    expect(authorization.authorize).not.toHaveBeenCalledWith("set-email", user);

    await service.updateUser(user, { name: undefined, image: null });
    expect(em.assign).toHaveBeenLastCalledWith(
      user,
      { image: null },
      undefined,
    );
    expect(user.image).toBeNull();

    await service.updateUser(user, { email: " New@Example.com " });
    expect(user.email).toBe("new@example.com");
    expect(authorization.authorize).toHaveBeenCalledWith("set-email", user);

    authorization.authorize.mockClear();
    await service.updateUser(user, { emailVerified: false });
    expect(authorization.authorize).toHaveBeenCalledWith("set-email", user);

    em.assign.mockClear();
    for (const field of ["id", "createdAt", "banned", "locale", "roles"]) {
      await expect(
        service.updateUser(user, { [field]: "overwritten" }),
      ).rejects.toThrow(`User update contains unsupported fields: ${field}`);
    }
    expect(em.assign).not.toHaveBeenCalled();
  });

  it("validates direct user permissions against the configured catalog and preserves exact casing", async () => {
    const { service: cased } = createService(true, {
      permissions: ["User:READ", "admin.user:read"],
      roles: { user: [] },
    });
    const casedUser = createUser();
    await cased.setUserPermissions(casedUser, ["User:READ"]);
    expect(casedUser.permissions).toEqual(["User:READ"]);
    await expect(
      cased.setUserPermissions(casedUser, ["User:read"]),
    ).rejects.toThrow("contains unknown permissions: User:read");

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

    const user = createUser();
    await expect(
      service.setUserPermissions(user, ["admin.user:read", "admin.user:read"]),
    ).rejects.toThrow("User contains duplicate permissions: admin.user:read");
    await expect(
      service.setUserPermissions(user, ["admin.user:read"]),
    ).resolves.toBe(user);
    expect(user.permissions).toEqual(["admin.user:read"]);
  });

  it("lists configured roles and permissions with grant availability and assigns only known roles", async () => {
    const { service, authorization } = createService(true, {
      permissions: [
        "admin.user:create",
        "admin.user:set-roles",
        "admin.user:read",
        "admin.user:delete",
      ],
      roles: {
        admin: ["admin.user:create", "admin.user:set-roles"],
        auditor: ["admin.user:read"],
        user: [],
      },
    });
    const user = createUser({
      permissions: ["admin.session:read"],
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
    await expect(
      service.setUserRoles(user, ["unknown"]),
    ).rejects.toBeInstanceOf(BadRequestException);

    authorization.canGrantPermissions.mockImplementation(
      (_options, _scope, permissions) =>
        permissions.every((permission) => permission === "admin.user:read"),
    );
    expect(service.listRoles()).toEqual([
      { role: "admin", grantable: false },
      { role: "user", grantable: false },
      { role: "auditor", grantable: true },
    ]);
    expect(service.listPermissions()).toEqual(
      DEFAULT_USER_PERMISSIONS.map((permission) => ({
        permission,
        grantable: permission === "admin.user:read",
      })),
    );
    authorization.authorize.mockImplementation(() => {
      throw new ForbiddenException();
    });
    expect(() => service.listRoles()).toThrow(ForbiddenException);
    expect(() => service.listPermissions()).toThrow(ForbiddenException);
  });

  it("sets an existing credential password or creates the account while enforcing password length", async () => {
    const { em, hash, service } = createService();
    const user = createUser({ id: "user-1" });
    const account = Object.assign(new Account(), {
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
        password: "first-hash",
        providerId: "credential",
        user: expect.objectContaining({ id: "user-1" }),
      }),
      undefined,
    );

    await expect(service.setUserPassword(user, "123456")).rejects.toThrow(
      "Password must contain at least 8 characters",
    );

    const shortPolicy = createService(true, {}, { minPasswordLength: 6 });
    shortPolicy.hash.mockResolvedValue("password-hash");
    await shortPolicy.service.createUser({
      email: "alice@example.com",
      name: "Alice",
      password: "123456",
    });
    await shortPolicy.service.setUserPassword(user, "123456");
    expect(shortPolicy.hash).toHaveBeenCalledTimes(2);
    await expect(
      shortPolicy.service.setUserPassword(user, "12345"),
    ).rejects.toThrow("Password must contain at least 6 characters");

    const bounded = createService(
      true,
      {},
      { maxPasswordLength: 16, minPasswordLength: 12 },
    );
    await expect(
      bounded.service.createUser({
        email: "alice@example.com",
        name: "Alice",
        password: "too-short",
      }),
    ).rejects.toThrow("Password must contain at least 12 characters");
    await expect(
      bounded.service.setUserPassword(user, "password-that-is-too-long"),
    ).rejects.toThrow("Password must contain at most 16 characters");
    expect(bounded.hash).not.toHaveBeenCalled();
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
});
