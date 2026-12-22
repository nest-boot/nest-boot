import { Args, Query, Resolver } from "@nest-boot/graphql";
import {
  getVariableValues,
  type GraphQLEnumType,
  type GraphQLSchema,
  Kind,
  parse,
} from "graphql";

import { Permission } from "../../src/common/enums/permission.enum.js";
import { DEFAULT_USER_PERMISSIONS } from "../../src/core/constants/user.constants.js";
import { UserRole } from "../../src/core/enums/user-role.enum.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { DEFAULT_WORKSPACE_PERMISSIONS } from "../../src/workspace/constants/workspace.constants.js";
import { WorkspaceRole } from "../../src/workspace/enums/workspace-role.enum.js";
import { buildAuthSchema } from "../fixtures/auth-schema.fixture.js";

@Resolver()
class EnumTestResolver {
  @Query(() => UserRole)
  userRole(
    @Args("role", { type: () => UserRole })
    role: string,
  ): string {
    return role;
  }
  @Query(() => WorkspaceRole)
  workspaceRole(): string {
    return "owner";
  }
  @Query(() => [Permission])
  apiKeyPermissions(
    @Args("permissions", { type: () => [Permission] })
    permissions: string[],
  ): string[] {
    return permissions;
  }
}

describe("auth enum registration", () => {
  const buildSchema = (options: AuthModuleOptions) =>
    buildAuthSchema([EnumTestResolver], options);
  const enumType = (schema: GraphQLSchema, name: string) =>
    schema.getType(name) as GraphQLEnumType;
  it("exposes member invitation management", async () => {
    const schema = await buildSchema({});
    const permission = enumType(schema, "Permission");
    expect(permission.coerceInputValue("WORKSPACE_MEMBER__INVITE")).toBe(
      "workspace-member:invite",
    );
    expect(permission.coerceOutputValue("admin.workspace:read")).toBe(
      "ADMIN__WORKSPACE__READ",
    );
  });
  it("keeps stored API-key grants serializable after tightening the allowlist", async () => {
    const schema = await buildSchema({
      features: {
        workspace: {
          enabled: true,
          permissions: ["project:read", "project:write"],
        },
        user: { permissions: ["admin.user:read"] },
        apiKey: {
          user: {
            enabled: true,
            allowedPermissions: ["admin.user:read", "project:read"],
          },
          workspace: {
            enabled: true,
            allowedPermissions: ["project:read"],
          },
        },
      },
    });
    expect(
      enumType(schema, "Permission")
        .getValues()
        .map(({ value }) => value),
    ).toEqual([
      ...DEFAULT_USER_PERMISSIONS,
      ...DEFAULT_WORKSPACE_PERMISSIONS,
      "project:read",
      "project:write",
    ]);
    expect(
      enumType(schema, "Permission").coerceOutputValue("project:write"),
    ).toBe("PROJECT__WRITE");
  });
  it("uses the full scope catalog for empty API-key enum configuration", async () => {
    const schema = await buildSchema({
      features: {
        workspace: { enabled: true, permissions: ["project:read"] },
        user: { permissions: ["admin.user:read"] },
        apiKey: {
          user: { enabled: true, allowedPermissions: [] },
          workspace: { enabled: true, allowedPermissions: [] },
        },
      },
    });
    expect(
      enumType(schema, "Permission")
        .getValues()
        .map(({ value }) => value),
    ).toEqual([
      ...DEFAULT_USER_PERMISSIONS,
      ...DEFAULT_WORKSPACE_PERMISSIONS,
      "project:read",
    ]);
  });
  it("builds configured roles and a shared permission enum", async () => {
    const schema = await buildSchema({
      features: {
        workspace: {
          enabled: true,
          roles: { "team-owner": [] },
          permissions: ["project:write"],
        },
        user: {
          roles: { "super-admin": [] },
          permissions: ["admin.user:read", "user-api-key:read"],
        },
        apiKey: {
          user: { enabled: true, allowedPermissions: ["user-api-key:read"] },
          workspace: {
            enabled: true,
            allowedPermissions: ["workspace-api-key:read"],
          },
        },
      },
    });
    const userRole = enumType(schema, "UserRole");
    expect(
      userRole.getValues().map(({ name, value }) => [name, value]),
    ).toEqual([
      ["ADMIN", "admin"],
      ["USER", "user"],
      ["SUPER_ADMIN", "super-admin"],
    ]);
    expect(userRole.coerceInputValue("SUPER_ADMIN")).toBe("super-admin");
    expect(userRole.coerceOutputValue("super-admin")).toBe("SUPER_ADMIN");
    expect(() => userRole.coerceInputValue("super-admin")).toThrow();
    expect(
      enumType(schema, "WorkspaceRole").coerceInputValue("TEAM_OWNER"),
    ).toBe("team-owner");
    const apiKey = enumType(schema, "Permission");
    expect(apiKey.getValues().map(({ name, value }) => [name, value])).toEqual([
      ...DEFAULT_USER_PERMISSIONS.map((value) => [
        value
          .toUpperCase()
          .replaceAll(".", "__")
          .replaceAll(":", "__")
          .replaceAll("-", "_"),
        value,
      ]),
      ...DEFAULT_WORKSPACE_PERMISSIONS.map((value) => [
        value
          .toUpperCase()
          .replaceAll(".", "__")
          .replaceAll(":", "__")
          .replaceAll("-", "_"),
        value,
      ]),
      ["PROJECT__WRITE", "project:write"],
    ]);
    expect(apiKey.coerceOutputValue("user-api-key:read")).toBe(
      "USER_API_KEY__READ",
    );
    expect(apiKey.coerceInputValue("ADMIN__USER__READ")).toBe(
      "admin.user:read",
    );
    expect(() => apiKey.coerceInputValue("user-api-key:read")).toThrow();
    const document = parse(
      "query($role: UserRole!, $permissions: [Permission!]!) { userRole(role: $role) apiKeyPermissions(permissions: $permissions) }",
    );
    const operation = document.definitions[0];
    if (operation.kind !== Kind.OPERATION_DEFINITION) {
      throw new Error("Missing operation");
    }
    expect(
      getVariableValues(schema, operation.variableDefinitions ?? [], {
        role: "SUPER_ADMIN",
        permissions: ["USER_API_KEY__READ"],
      }).variableValues?.coerced,
    ).toEqual({ role: "super-admin", permissions: ["user-api-key:read"] });
  });
  it.each(["user", "workspace"] as const)(
    "keeps built-in enums when %s permission additions are empty",
    async (scope) => {
      const schema = await buildSchema({ [scope]: { permissions: [] } });
      expect(
        enumType(schema, "Permission").coerceInputValue("ADMIN__USER__READ"),
      ).toBe("admin.user:read");
    },
  );
});
