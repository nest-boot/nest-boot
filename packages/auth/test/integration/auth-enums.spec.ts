import { Args, Query, Resolver } from "@nest-boot/graphql";
import {
  getVariableValues,
  type GraphQLEnumType,
  type GraphQLSchema,
  Kind,
  parse,
} from "graphql";

import { SystemApiKeyPermission } from "../../src/api-key/enums/system-api-key-permission.enum.js";
import { UserApiKeyPermission } from "../../src/api-key/enums/user-api-key-permission.enum.js";
import { WorkspaceApiKeyPermission } from "../../src/api-key/enums/workspace-api-key-permission.enum.js";
import { DEFAULT_USER_PERMISSIONS } from "../../src/core/constants/user.constants.js";
import { UserPermission } from "../../src/core/enums/user-permission.enum.js";
import { UserRole } from "../../src/core/enums/user-role.enum.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { DEFAULT_WORKSPACE_PERMISSIONS } from "../../src/workspace/constants/workspace.constants.js";
import { WorkspacePermission } from "../../src/workspace/enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../../src/workspace/enums/workspace-role.enum.js";
import { buildAuthSchema } from "../fixtures/auth-schema.fixture.js";

@Resolver()
class EnumTestResolver {
  @Query(() => [SystemApiKeyPermission])
  storedApiKeyPermissions(): string[] {
    return [];
  }
  @Query(() => [WorkspaceApiKeyPermission])
  workspaceApiKeyPermissions(): string[] {
    return [];
  }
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
  @Query(() => [UserPermission])
  userPermissions(): string[] {
    return [];
  }
  @Query(() => [WorkspacePermission])
  workspacePermissions(): string[] {
    return [];
  }
  @Query(() => [UserApiKeyPermission])
  apiKeyPermissions(
    @Args("permissions", { type: () => [UserApiKeyPermission] })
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
    for (const name of [
      "WorkspacePermission",
      "UserApiKeyPermission",
      "WorkspaceApiKeyPermission",
    ]) {
      const permission = enumType(schema, name);
      expect(permission.coerceInputValue("WORKSPACE_MEMBER__INVITE")).toBe(
        "workspace-member:invite",
      );
      expect(permission.coerceOutputValue("workspace-member:invite")).toBe(
        "WORKSPACE_MEMBER__INVITE",
      );
    }
  });
  it("keeps stored API-key grants serializable after tightening the allowlist", async () => {
    const schema = await buildSchema({
      features: {
        workspace: {
          enabled: true,
          permissions: ["project:read", "project:write"],
        },
        user: { permissions: ["user:read"] },
        apiKey: {
          user: {
            enabled: true,
            allowedPermissions: ["user:read", "project:read"],
          },
          workspace: {
            enabled: true,
            allowedPermissions: ["user:read", "project:read"],
          },
        },
      },
    });
    expect(
      enumType(schema, "UserApiKeyPermission")
        .getValues()
        .map(({ value }) => value),
    ).toEqual([
      ...DEFAULT_USER_PERMISSIONS,
      ...DEFAULT_WORKSPACE_PERMISSIONS,
      "project:read",
      "project:write",
    ]);
    const workspace = enumType(schema, "WorkspaceApiKeyPermission");
    expect(workspace.getValues().map(({ value }) => value)).toEqual([
      ...DEFAULT_WORKSPACE_PERMISSIONS,
      "project:read",
      "project:write",
    ]);
    expect(() => workspace.coerceInputValue("USER__READ")).toThrow();
    expect(workspace.coerceOutputValue("project:write")).toBe("PROJECT__WRITE");
    expect(
      enumType(schema, "UserApiKeyPermission").coerceOutputValue(
        "project:write",
      ),
    ).toBe("PROJECT__WRITE");
    const output = enumType(schema, "SystemApiKeyPermission");
    expect(() => output.coerceOutputValue("project:write")).toThrow();
    expect(output.coerceOutputValue("user:read")).toBe("USER__READ");
    expect(output.coerceOutputValue("workspace:read-any")).toBe(
      "WORKSPACE__READ_ANY",
    );
  });
  it("uses the full scope catalog for empty API-key enum configuration", async () => {
    const schema = await buildSchema({
      features: {
        workspace: { enabled: true, permissions: ["project:read"] },
        user: { permissions: ["user:read"] },
        apiKey: {
          user: { enabled: true, allowedPermissions: [] },
          workspace: { enabled: true, allowedPermissions: [] },
        },
      },
    });
    expect(
      enumType(schema, "UserApiKeyPermission")
        .getValues()
        .map(({ value }) => value),
    ).toEqual([
      ...DEFAULT_USER_PERMISSIONS,
      ...DEFAULT_WORKSPACE_PERMISSIONS,
      "project:read",
    ]);
    expect(
      enumType(schema, "WorkspaceApiKeyPermission")
        .getValues()
        .map(({ value }) => value),
    ).toEqual([...DEFAULT_WORKSPACE_PERMISSIONS, "project:read"]);
  });
  it("builds configured roles and scope-specific API-key permissions", async () => {
    const schema = await buildSchema({
      features: {
        workspace: {
          enabled: true,
          roles: { "team-owner": [] },
          permissions: ["project:write"],
        },
        user: {
          roles: { "super-admin": [] },
          permissions: ["user:read", "user-api-key:read"],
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
    const apiKey = enumType(schema, "UserApiKeyPermission");
    expect(apiKey.getValues().map(({ name, value }) => [name, value])).toEqual([
      ...DEFAULT_USER_PERMISSIONS.map((value) => [
        value.toUpperCase().replaceAll(":", "__").replaceAll("-", "_"),
        value,
      ]),
      ...DEFAULT_WORKSPACE_PERMISSIONS.map((value) => [
        value.toUpperCase().replaceAll(":", "__").replaceAll("-", "_"),
        value,
      ]),
      ["PROJECT__WRITE", "project:write"],
    ]);
    expect(apiKey.coerceOutputValue("user-api-key:read")).toBe(
      "USER_API_KEY__READ",
    );
    expect(apiKey.coerceInputValue("USER__READ")).toBe("user:read");
    expect(() => apiKey.coerceInputValue("user-api-key:read")).toThrow();
    const document = parse(
      "query($role: UserRole!, $permissions: [UserApiKeyPermission!]!) { userRole(role: $role) apiKeyPermissions(permissions: $permissions) }",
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
        enumType(schema, "UserPermission").coerceInputValue("USER__READ"),
      ).toBe("user:read");
    },
  );
});
