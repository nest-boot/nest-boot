import { EntityManager } from "@mikro-orm/core";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";
import type { Mocked } from "vitest";

import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { AuthAbility } from "../../common/auth.ability.js";
import * as authorizeUtil from "../../common/utils/authorize.util.js";
import * as getAuthAbilityUtil from "../../common/utils/get-auth-ability.util.js";
import * as getCountAuthorizationUtil from "../../common/utils/get-count-authorization.util.js";
import { UserConnection } from "../dtos/user.connection.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { UserService } from "./user.service.js";

/**
 * Creates a User entity instance without synthetic unpersisted defaults.
 * @param values - Properties assigned to the user entity.
 * @returns Hydrated test user entity.
 */
function createUser(values: Partial<User> = {}): User {
  const user = new User();
  Object.assign(user, { id: "user-1" }, values);
  return user;
}

/**
 * Creates a UserService instance with minimal mocked persistence and authorization.
 * @param options - Optional authentication configuration overrides.
 * @returns Test service and spies.
 */
function createService(options: AuthModuleOptions = {}) {
  const sessionContext = {
    role: "authenticated",
    variables: { "app.auth.user.id": "actor" },
  };
  const em = {
    findOne: vi.fn(),
    fork: vi.fn(),
    getSessionContext: vi.fn(() => sessionContext),
  } as unknown as Mocked<EntityManager>;
  const authorize = vi
    .spyOn(authorizeUtil, "authorize")
    .mockImplementation(() => undefined);
  const getAuthAbility = vi
    .spyOn(getAuthAbilityUtil, "getAuthAbility")
    .mockReturnValue(new AuthAbility([{ action: "manage", subject: "all" }]));
  return {
    authorize,
    getAuthAbility,
    em,
    sessionContext,
    service: new UserService(testRepositories(em).user, em, {
      ...options,
      features: { admin: { enabled: true }, ...options.features },
    }),
  };
}

describe("UserService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes default and configured password length limits", () => {
    expect(createService().service.getPasswordPolicy()).toEqual({
      minLength: 8,
      maxLength: 128,
    });
    expect(
      createService({
        emailAndPassword: { minPasswordLength: 6, maxPasswordLength: 16 },
      }).service.getPasswordPolicy(),
    ).toEqual({ minLength: 6, maxLength: 16 });
  });

  it("gets a user by identifier or normalized email within the request RLS scope", async () => {
    const { authorize, em, service } = createService();
    const user = createUser({
      email: "alice@example.com",
      id: "user-1",
    });
    em.findOne.mockResolvedValue(user);

    await expect(service.getUser("user-1")).resolves.toBe(user);
    expect(em.findOne).toHaveBeenCalledWith(User, { id: "user-1" }, undefined);
    expect(authorize).toHaveBeenCalledWith("read", User);

    await expect(service.getUserByEmail(" Alice@Example.com ")).resolves.toBe(
      user,
    );
    expect(em.findOne).toHaveBeenLastCalledWith(
      User,
      {
        email: "alice@example.com",
      },
      undefined,
    );
  });

  it("paginates and counts users with list authorization and request RLS context", async () => {
    const { authorize, em, service, sessionContext } = createService();
    const connection = { edges: [], pageInfo: {} };
    const find = vi
      .spyOn(ConnectionManager.prototype, "find")
      .mockResolvedValue(connection as never);
    const countResult = { count: 2, precision: "EXACT" };
    const count = vi
      .spyOn(ConnectionManager.prototype, "count")
      .mockResolvedValue(countResult as never);
    const assertMatch = vi.fn();
    vi.spyOn(
      getCountAuthorizationUtil,
      "getCountAuthorization",
    ).mockReturnValue(assertMatch);

    const args = { first: 10 };
    await expect(service.getUserConnection(args)).resolves.toBe(connection);
    expect(authorize).toHaveBeenCalledWith("read", User);
    expect(find).toHaveBeenCalledExactlyOnceWith(UserConnection, args);
    expect(em.fork).not.toHaveBeenCalled();
    expect(em.getSessionContext()).toEqual(sessionContext);

    await expect(service.getUserCount({})).resolves.toBe(countResult);
    expect(count).toHaveBeenCalledExactlyOnceWith(
      UserConnection,
      {},
      { assertMatch },
    );

    find.mockClear();
    authorize.mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(service.getUserConnection(args)).rejects.toThrow(
      ForbiddenException,
    );
    expect(find).not.toHaveBeenCalled();
  });

  it("enforces conditional instance read abilities on user connection edges", async () => {
    const { authorize, getAuthAbility, service } = createService();
    authorize.mockRestore();
    getAuthAbility.mockRestore();
    const node = createUser({ id: "allowed" });
    const result = {
      edges: [{ node, cursor: "cursor" }],
      pageInfo: { hasNextPage: true },
    };
    vi.spyOn(ConnectionManager.prototype, "find").mockResolvedValue(
      result as never,
    );

    await RequestContext.run(
      async () => {
        RequestContext.set(
          AuthAbility,
          new AuthAbility([
            { action: "manage", subject: "all" },
            {
              action: "read",
              subject: "User",
              inverted: true,
              conditions: { id: "blocked" },
            },
          ]),
        );
        await expect(service.getUserConnection({ first: 1 })).resolves.toBe(
          result,
        );
        node.id = "blocked";
        await expect(service.getUserConnection({ first: 1 })).rejects.toThrow(
          ForbiddenException,
        );
      },
      { type: "test" },
    );
  });

  it("resolves effective permissions from default or assigned roles and direct grants", () => {
    const { service: customDefault } = createService({
      features: {
        user: {
          defaultRole: "customer",
          permissions: [],
          roles: { customer: [] },
        },
      },
    });
    expect(
      customDefault.getEffectiveUserPermissions(
        createUser({ roles: undefined, permissions: [] }),
      ),
    ).toEqual([]);

    const { service } = createService({
      features: {
        workspace: { enabled: true },
        user: {
          permissions: ["admin.user:read"],
          roles: {
            auditor: ["admin.user:read"],
            user: [],
          },
        },
      },
    });
    const user = createUser({
      permissions: ["admin.session:read"],
      roles: ["auditor", "user"],
    });
    expect(service.getEffectiveUserPermissions(user)).toEqual([
      "admin.user:read",
      "workspace:create",
      "admin.session:read",
    ]);
  });

  it("compares flattened permissions with exact permission casing", () => {
    const { service } = createService({
      features: {
        user: {
          permissions: ["User:READ", "user:read"],
          roles: { user: [] },
        },
      },
    });
    const casedUser = createUser({
      roles: ["user"],
      permissions: ["User:READ"],
    });
    expect(
      service.hasPermissions(casedUser, { permissions: { User: ["READ"] } }),
    ).toBe(true);
    expect(
      service.hasPermissions(casedUser, { permissions: { user: ["read"] } }),
    ).toBe(false);

    const multiUser = createUser({
      roles: ["user"],
      permissions: ["admin.user:read", "admin.session:revoke"],
    });
    expect(
      service.hasPermissions(multiUser, {
        permissions: { "admin.session": ["revoke"], "admin.user": ["read"] },
      }),
    ).toBe(true);
    expect(
      service.hasPermissions(multiUser, {
        permissions: { "admin.user": ["delete"] },
      }),
    ).toBe(false);
  });

  it("classifies users with any configured admin role as administrators", () => {
    const { service } = createService({
      features: {
        user: {
          adminRoles: ["admin", "superadmin"],
          permissions: [],
          roles: { admin: [], superadmin: [], user: [] },
        },
      },
    });
    expect(service.isAdmin(createUser({ roles: ["auditor"] }))).toBe(false);
    expect(
      service.isAdmin(createUser({ roles: ["auditor", "superadmin"] })),
    ).toBe(true);
  });
});
