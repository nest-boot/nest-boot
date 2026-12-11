import {
  Args,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { Test, type TestingModule } from "@nestjs/testing";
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
import { AuthEnumRegistry } from "../../src/core/auth-enum-registry.js";
import { DEFAULT_USER_PERMISSIONS } from "../../src/core/constants/user.constants.js";
import { UserPermission } from "../../src/core/enums/user-permission.enum.js";
import { UserRole } from "../../src/core/enums/user-role.enum.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { DEFAULT_WORKSPACE_PERMISSIONS } from "../../src/workspace/constants/workspace.constants.js";
import { WorkspacePermission } from "../../src/workspace/enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../../src/workspace/enums/workspace-role.enum.js";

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
  const registrations: AuthEnumRegistry[] = [];
  let schemaModuleRef: TestingModule;
  let schemaFactory: GraphQLSchemaFactory;

  beforeAll(async () => {
    schemaModuleRef = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();
    schemaFactory = schemaModuleRef.get(GraphQLSchemaFactory);
  });

  afterAll(async () => {
    await schemaModuleRef?.close();
  });

  const register = (options: AuthModuleOptions) => {
    const registry = new AuthEnumRegistry({
      ...options,
      features: { workspace: true, ...options.features },
    });
    registrations.push(registry);
    return registry;
  };
  afterEach(() => {
    registrations.splice(0).forEach((registry) => {
      registry.onModuleDestroy();
    });
  });
  const buildSchema = async () =>
    await schemaFactory.create([EnumTestResolver]);
  const enumType = (schema: GraphQLSchema, name: string) =>
    schema.getType(name) as GraphQLEnumType;
  it("exposes member invitation management", async () => {
    register({});
    const schema = await buildSchema();
    for (const name of [
      "WorkspacePermission",
      "UserApiKeyPermission",
      "WorkspaceApiKeyPermission",
    ]) {
      const permission = enumType(schema, name);
      expect(permission.parseValue("WORKSPACE_MEMBER__INVITE")).toBe(
        "workspace-member:invite",
      );
      expect(permission.serialize("workspace-member:invite")).toBe(
        "WORKSPACE_MEMBER__INVITE",
      );
    }
  });
  it("keeps stored API-key grants serializable after tightening the allowlist", async () => {
    register({
      features: { workspace: true },
      user: { permissions: ["user:read"] },
      workspace: { permissions: ["project:read", "project:write"] },
      apiKey: {
        user: { allowedPermissions: ["user:read", "project:read"] },
        workspace: { allowedPermissions: ["user:read", "project:read"] },
      },
    });
    const schema = await buildSchema();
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
    expect(() => workspace.parseValue("USER__READ")).toThrow();
    expect(workspace.serialize("project:write")).toBe("PROJECT__WRITE");
    expect(
      enumType(schema, "UserApiKeyPermission").serialize("project:write"),
    ).toBe("PROJECT__WRITE");
    const output = enumType(schema, "SystemApiKeyPermission");
    expect(() => output.serialize("project:write")).toThrow();
    expect(output.serialize("user:read")).toBe("USER__READ");
    expect(output.serialize("workspace:read-any")).toBe("WORKSPACE__READ_ANY");
  });
  it("uses the full scope catalog for empty API-key enum configuration", async () => {
    register({
      features: { workspace: true },
      user: { permissions: ["user:read"] },
      workspace: { permissions: ["project:read"] },
      apiKey: {
        user: { allowedPermissions: [] },
        workspace: { allowedPermissions: [] },
      },
    });
    const schema = await buildSchema();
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
    register({
      features: { workspace: true },
      user: {
        roles: { "super-admin": [] },
        permissions: ["user:read", "user-api-key:read"],
      },
      workspace: {
        roles: { "team-owner": [] },
        permissions: ["project:write"],
      },
      apiKey: {
        user: { allowedPermissions: ["user-api-key:read"] },
        workspace: { allowedPermissions: ["workspace-api-key:read"] },
      },
    });
    const schema = await buildSchema();
    const userRole = enumType(schema, "UserRole");
    expect(
      userRole.getValues().map(({ name, value }) => [name, value]),
    ).toEqual([
      ["ADMIN", "admin"],
      ["USER", "user"],
      ["SUPER_ADMIN", "super-admin"],
    ]);
    expect(userRole.parseValue("SUPER_ADMIN")).toBe("super-admin");
    expect(userRole.serialize("super-admin")).toBe("SUPER_ADMIN");
    expect(() => userRole.parseValue("super-admin")).toThrow();
    expect(enumType(schema, "WorkspaceRole").parseValue("TEAM_OWNER")).toBe(
      "team-owner",
    );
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
    expect(apiKey.serialize("user-api-key:read")).toBe("USER_API_KEY__READ");
    expect(apiKey.parseValue("USER__READ")).toBe("user:read");
    expect(() => apiKey.parseValue("user-api-key:read")).toThrow();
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
      }),
    ).toEqual({
      coerced: { role: "super-admin", permissions: ["user-api-key:read"] },
    });
  });
  it.each(["user", "workspace"] as const)(
    "keeps built-in enums when %s permission additions are empty",
    async (scope) => {
      register({ [scope]: { permissions: [] } });
      register({});
      const schema = await buildSchema();
      expect(enumType(schema, "UserPermission").parseValue("USER__READ")).toBe(
        "user:read",
      );
    },
  );
  it("rejects conflicting live registrations and releases them on shutdown", async () => {
    const first = register({});
    const duplicate = register({});
    const schema = await buildSchema();
    const changed = { user: { roles: { reader: [] } } };
    expect(() => register(changed)).toThrow("Concurrent AuthModule");
    first.onModuleDestroy();
    first.onModuleDestroy();
    expect(() => register(changed)).toThrow("Concurrent AuthModule");
    duplicate.onModuleDestroy();
    register(changed);
    expect(enumType(await buildSchema(), "UserRole").parseValue("READER")).toBe(
      "reader",
    );
    expect(
      enumType(schema, "UserRole")
        .getValues()
        .map(({ name }) => name),
    ).toEqual(["ADMIN", "USER"]);
  });
});
