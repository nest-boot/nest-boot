import { NotFoundException } from "@nestjs/common";
import { type Mocked } from "vitest";

import { User } from "../../core/entities/user.entity.js";
import { type UserService } from "../../core/services/user.service.js";
import { type AdminUserService } from "../services/admin-user.service.js";
import { AdminUserResolver } from "./admin-user.resolver.js";

describe("AdminUserResolver", () => {
  it("returns only identifiers after administrative writes", async () => {
    const user = { id: "created-user", name: "Private profile" } as User;
    const { resolver, adminUserService } = createResolver({
      createUser: vi.fn().mockResolvedValue(user),
      updateUser: vi.fn().mockResolvedValue(user),
      setUserRoles: vi.fn().mockResolvedValue(user),
      setUserPermissions: vi.fn().mockResolvedValue(user),
      banUser: vi.fn().mockResolvedValue(user),
      unbanUser: vi.fn().mockResolvedValue(user),
    });
    const input = {
      email: "new@example.com",
      name: "New",
      password: "password",
    };
    for (const result of [
      resolver.createUser(input),
      resolver.updateUser(user.id, { name: "Updated" }),
      resolver.setUserRoles(user.id, { roles: ["user"] }),
      resolver.setUserPermissions(user.id, { permissions: [] }),
      resolver.banUser(user.id, { reason: "Test", expiresIn: 60 }),
      resolver.unbanUser(user.id),
    ]) {
      await expect(result).resolves.toEqual({ id: user.id });
    }
    expect(adminUserService.createUser).toHaveBeenCalledWith(input);
    expect(adminUserService.updateUser).toHaveBeenCalledWith(user.id, {
      name: "Updated",
    });
    expect(adminUserService.banUser).toHaveBeenCalledWith(user.id, {
      banReason: "Test",
      banExpiresIn: 60,
    });
    expect(adminUserService.unbanUser).toHaveBeenCalledWith(user.id);
  });

  it("delegates deletion to AdminUserService.deleteUser", async () => {
    const user = { id: "user-1", name: "Deleted user" } as User;
    const { resolver, adminUserService, userService } = createResolver(
      { deleteUser: vi.fn(async () => user) },
      { getUser: vi.fn(async () => user) },
    );
    await expect(resolver.deleteUser(user.id)).resolves.toEqual({
      id: user.id,
    });
    expect(userService.getUser).not.toHaveBeenCalled();
    expect(adminUserService.deleteUser).toHaveBeenCalledWith(user.id);
  });

  it("propagates a missing-user error from the deletion service", async () => {
    const { resolver, adminUserService } = createResolver(
      { deleteUser: vi.fn().mockRejectedValue(new NotFoundException()) },
      { getUser: vi.fn(async () => null) },
    );
    await expect(resolver.deleteUser("missing")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(adminUserService.deleteUser).toHaveBeenCalledWith("missing");
  });

  it("delegates user lookup, pagination, and count queries to UserService", async () => {
    const user = { id: "user-1" } as User;
    const connection = { nodes: [], edges: [], pageInfo: {} };
    const count = { count: 1, precision: "EXACT" as const };
    const { resolver, userService } = createResolver(
      {},
      {
        getUser: vi.fn().mockResolvedValue(user),
        getUserConnection: vi.fn().mockResolvedValue(connection),
        getUserCount: vi.fn().mockResolvedValue(count),
      },
    );
    const args = { first: 10, after: "cursor", query: "alice" };
    await expect(resolver.users(args)).resolves.toBe(connection);
    await expect(resolver.usersCount({})).resolves.toBe(count);
    await expect(resolver.user(user.id)).resolves.toBe(user);
    expect(userService.getUserConnection).toHaveBeenCalledWith(args);
    expect(userService.getUserCount).toHaveBeenCalledWith({});
    expect(userService.getUser).toHaveBeenCalledWith(user.id);
  });

  it("updates permissions and password through AdminUserService", async () => {
    const user = { id: "user-1" } as User;
    const { resolver, adminUserService } = createResolver({
      setUserPassword: vi.fn(async () => undefined),
      setUserPermissions: vi.fn(async () => user),
    });
    await expect(
      resolver.setUserPermissions(user.id, {
        permissions: ["user:read"],
      }),
    ).resolves.toEqual({ id: user.id });
    expect(adminUserService.setUserPermissions).toHaveBeenCalledWith(user.id, [
      "user:read",
    ]);
    await expect(
      resolver.setUserPassword(user.id, { password: "new-password" }),
    ).resolves.toBe(true);
    expect(adminUserService.setUserPassword).toHaveBeenCalledWith(
      user.id,
      "new-password",
    );
  });

  it("lists configured roles and updates a user role", async () => {
    const user = { id: "user-1" } as User;
    const roles = [{ role: "admin", grantable: false }];
    const permissions = [{ permission: "user:read", grantable: true }];
    const { resolver, adminUserService } = createResolver({
      listPermissions: vi.fn(() => permissions),
      listRoles: vi.fn(() => roles),
      setUserRoles: vi.fn(async () => user),
    });
    expect(resolver.userRoles()).toEqual(roles);
    expect(resolver.userPermissions()).toEqual(permissions);
    await expect(
      resolver.setUserRoles(user.id, { roles: ["admin"] }),
    ).resolves.toEqual({ id: user.id });
    expect(adminUserService.setUserRoles).toHaveBeenCalledWith(user.id, [
      "admin",
    ]);
  });
});

/**
 * Creates an AdminUserResolver with mocked AdminUserService and UserService dependencies.
 * @param adminOverrides - AdminUserService methods replaced for this test.
 * @param userOverrides - UserService methods replaced for this test.
 * @returns Resolver and its mocked dependencies.
 */
function createResolver(
  adminOverrides: Partial<AdminUserService> = {},
  userOverrides: Partial<UserService> = {},
) {
  const adminUserService = adminOverrides as Mocked<AdminUserService>;
  const userService = userOverrides as Mocked<UserService>;
  return {
    adminUserService,
    userService,
    resolver: new AdminUserResolver(adminUserService, userService),
  };
}
