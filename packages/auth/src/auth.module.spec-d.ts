import type { AbilityBuilder } from "@casl/ability";
import { expectTypeOf } from "vitest";

import { AuthModule } from "./auth.module.js";
import type {
  ApiKey,
  AuthAbility,
  BuildAbilityContext,
  PermissionName,
  RoleName,
  SystemApiKey,
  UserApiKey,
  WorkspaceApiKey,
} from "./index.js";

// Checked by the auth typecheck task, not by the runtime test runner.
type AuthExports = typeof import("./index.js");
expectTypeOf<AuthExports>().not.toHaveProperty("BaseApiKey");
expectTypeOf<AuthExports>().not.toHaveProperty("ApiKeyRepository");
expectTypeOf<AuthExports>().not.toHaveProperty("UserApiKeyRepository");
expectTypeOf<AuthExports>().not.toHaveProperty("WorkspaceApiKeyRepository");
expectTypeOf<AuthExports>().not.toHaveProperty("SystemApiKeyRepository");
expectTypeOf<ApiKey["kind"]>().toEqualTypeOf<
  "user" | "workspace_member" | "system_account"
>();
expectTypeOf<UserApiKey["kind"]>().toEqualTypeOf<"user">();
expectTypeOf<WorkspaceApiKey["kind"]>().toEqualTypeOf<"workspace_member">();
expectTypeOf<SystemApiKey["kind"]>().toEqualTypeOf<"system_account">();

type ValidRoles = "owner" | "admin" | "super-admin" | "level2" | "a";
type InvalidRoles =
  | ""
  | "Owner"
  | "ADMIN"
  | "team_admin"
  | "super--admin"
  | "super---admin"
  | "2admin"
  | "-admin"
  | "admin-"
  | "_admin"
  | "admin "
  | " admin"
  | "ad min"
  | "admin\n"
  | "user:read"
  | "équipe"
  | "管理员"
  | "true"
  | "false"
  | "null"
  | "__type";

expectTypeOf<RoleName<ValidRoles>>().toEqualTypeOf<ValidRoles>();
expectTypeOf<RoleName<InvalidRoles>>().toEqualTypeOf<never>();
expectTypeOf<RoleName<"owner" | "Owner">>().toEqualTypeOf<"owner">();
expectTypeOf<RoleName<string>>().toEqualTypeOf<never>();
expectTypeOf<RoleName<`admin${string}`>>().toEqualTypeOf<never>();
expectTypeOf<RoleName<never>>().toEqualTypeOf<never>();

type ValidPermissions =
  | "admin.workspace:read"
  | "my-app.report:read-own"
  | "user:read"
  | "user-api-key:read"
  | "user:set-roles"
  | "workspace-api-key:write"
  | "workspace-member:set-roles"
  | "resource2:action3"
  | "true:false"
  | "null:read";
type InvalidPermissions =
  | ""
  | "read"
  | "User:read"
  | "user:Read"
  | "user:"
  | ":read"
  | "workspace:read:all"
  | "report:read:own-team"
  | "Admin.user:read"
  | "admin..user:read"
  | "admin.user.extra:read"
  | "admin.:read"
  | ".user:read"
  | "user:admin.read"
  | "user:read:all:extra"
  | "user:read:"
  | "user:read:Bad"
  | "user:read:bad_scope"
  | "user :read"
  | "user:read "
  | "user:read\n"
  | "2user:read"
  | "user:2read"
  | "-user:read"
  | "user-:read"
  | "user:read-"
  | "user:_read"
  | "用户:read"
  | "user:读取"
  | "user:*"
  | "user_api_key:read"
  | "user:set_role";
type ConsecutiveHyphenPermissions =
  | "api--key:read"
  | "api---key:read"
  | "user:set--role"
  | "user:set---role";
expectTypeOf<
  PermissionName<ConsecutiveHyphenPermissions>
>().toEqualTypeOf<never>();

expectTypeOf<
  PermissionName<ValidPermissions>
>().toEqualTypeOf<ValidPermissions>();
expectTypeOf<PermissionName<InvalidPermissions>>().toEqualTypeOf<never>();
expectTypeOf<
  PermissionName<"user-api-key:read" | "user:Read">
>().toEqualTypeOf<"user-api-key:read">();
expectTypeOf<PermissionName<string>>().toEqualTypeOf<never>();
expectTypeOf<PermissionName<`user:${string}`>>().toEqualTypeOf<never>();
expectTypeOf<PermissionName<`${string}:read`>>().toEqualTypeOf<never>();
expectTypeOf<PermissionName<never>>().toEqualTypeOf<never>();

// @ts-expect-error Uppercase role literals must not be assignable.
const invalidRole: RoleName<"Owner"> = "Owner";
// @ts-expect-error Permission segments must both be nonempty.
const invalidPermission: PermissionName<"user:"> = "user:";
expectTypeOf(invalidRole).toEqualTypeOf<never>();
expectTypeOf(invalidPermission).toEqualTypeOf<never>();

AuthModule.forRoot({
  features: {
    workspace: {
      enabled: true,
      permissions: ["workspace-api-key:write"],
      roles: { "team-owner": ["workspace-api-key:write", "workspace:update"] },
      creatorRole: "team-owner",
      defaultRole: "team-owner",
    },
    user: {
      permissions: ["report:read"],
      roles: {
        "super-admin": ["report:read", "admin.user:read"],
        admin: ["report:read"],
      },
      defaultRole: "super-admin",
      adminRoles: ["super-admin"],
    },
    apiKey: {
      user: {
        enabled: true,
        allowedPermissions: [
          "report:read",
          "workspace-api-key:write",
          "admin.user:read",
        ],
      },
    },
  },
  buildAbility: ({ builder, permissions }) => {
    expectTypeOf(builder).toEqualTypeOf<AbilityBuilder<AuthAbility>>();
    expectTypeOf<BuildAbilityContext["builder"]>().toEqualTypeOf<
      AbilityBuilder<AuthAbility>
    >();
    if (permissions.includes("report:read")) {
      builder.can("read", "Report").because("Readable reports");
    }
    // @ts-expect-error Effective permissions only accept declared catalog names.
    permissions.includes("report:delete");
    // @ts-expect-error The permission-binding argument was removed.
    builder.can({ user: "report:read" }, "read", "Report");
    expectTypeOf(builder.build()).toEqualTypeOf<AuthAbility>();
  },
});

AuthModule.forRoot({
  features: {
    user: {
      // @ts-expect-error Invalid permission names cannot enter the catalog.
      permissions: ["Report:read"],
    },
  },
});
AuthModule.forRoot({
  features: {
    user: {
      // @ts-expect-error Role keys must be GraphQL-safe lowercase identifiers.
      roles: { Admin: [] },
    },
  },
});
AuthModule.forRoot({
  features: {
    workspace: {
      enabled: true,
      roles: { leader: [], guest: [] },
      // @ts-expect-error The creator role must reference a configured key.
      creatorRole: "missing-role",
    },
  },
});
AuthModule.forRoot({
  features: {
    user: {
      permissions: ["report:read"],
      // @ts-expect-error Role grants must come from the configured catalog.
      roles: { reader: ["report:write"] },
    },
  },
});
AuthModule.forRoot({
  features: {
    user: {
      // @ts-expect-error Underscores are not allowed in role names.
      roles: { super_admin: [] },
    },
  },
});
AuthModule.forRoot({
  features: {
    user: {
      // @ts-expect-error Underscores are not allowed in permission names.
      permissions: ["user_api_key:read"],
    },
  },
});
declare const dynamicPermission: string;
AuthModule.forRoot({
  features: {
    workspace: { enabled: true, permissions: ["project:read"] },
    user: { permissions: ["report:read"] },
    apiKey: {
      user: {
        enabled: true,
        defaultPermissions: ["admin.user:read", "report:read", "project:read"],
      },
      workspace: { enabled: true, defaultPermissions: ["project:read"] },
    },
  },
});
AuthModule.forRoot({
  features: {
    user: { permissions: ["report:read"] },
    apiKey: {
      workspace: {
        enabled: true,
        // @ts-expect-error WorkspaceMember keys cannot carry user-only permissions.
        defaultPermissions: ["report:read"],
      },
    },
  },
});
declare const dynamicRole: string;
AuthModule.forRoot({
  features: {
    user: {
      permissions: [dynamicPermission],
      roles: { [dynamicRole]: [dynamicPermission] },
      defaultRole: dynamicRole,
      adminRoles: [dynamicRole],
    },
  },
});
AuthModule.forRoot({
  features: {
    workspace: { enabled: true, permissions: ["project:read"] },
    user: { permissions: ["report:read"] },
  },
  buildAbility: ({
    builder: { can, cannot },
    user,
    workspace,
    member,
    permissions,
    userPermissions,
    workspacePermissions,
  }) => {
    if (permissions.includes("report:read")) {
      can("read", "Report");
    }
    if (permissions.includes("project:read")) {
      can("read", "Project");
    }
    can(["read", "update"], "Report", ["title"], { published: true }).because(
      "Published reports",
    );
    cannot("delete", "Report").because("Retain reports");
    // @ts-expect-error Unknown permission names must not broaden the configured catalog.
    permissions.includes("project:delete");
    expectTypeOf(user?.id).toExtend<string | undefined>();
    expectTypeOf(workspace?.id).toExtend<string | undefined>();
    expectTypeOf(member?.id).toExtend<string | undefined>();
    // @ts-expect-error The combined effective permission snapshot is readonly.
    permissions.push("report:read");
    // @ts-expect-error Effective permission snapshots are readonly.
    userPermissions.push("report:read");
    // @ts-expect-error The workspace source still does not contain user-only permissions.
    workspacePermissions.includes("report:read");
  },
});

AuthModule.forRoot({
  features: {
    admin: { enabled: true },
    apiKey: {
      system: {
        enabled: true,
        defaultPrefix: "machine_",
        defaultPermissions: ["admin.user:read"],
        // @ts-expect-error System keys accept only platform permissions.
        allowedPermissions: ["report:read"],
      },
    },
  },
});

AuthModule.forRootAsync({
  features: {
    user: {
      permissions: ["report:read"],
      roles: { reader: ["report:read"] },
      defaultRole: "reader",
    },
    workspace: { enabled: true, permissions: ["project:read"] },
    oauthProvider: { enabled: true, allowedPermissions: ["project:read"] },
  },
  useFactory: () => ({
    buildAbility: ({ permissions }) => {
      permissions.includes("report:read");
      permissions.includes("project:read");
      // @ts-expect-error The factory must retain the declared permission union.
      permissions.includes("project:delete");
    },
  }),
});
AuthModule.forRootAsync({
  features: {
    user: {
      roles: { reader: [] },
      // @ts-expect-error Async registration must check lifecycle roles too.
      defaultRole: "owner",
    },
  },
  useFactory: () => ({}),
});
AuthModule.forRoot({
  features: {
    oauthProvider: { enabled: false },
    // @ts-expect-error Core user identity has no switch.
    user: { enabled: true },
    apiKey: {
      // @ts-expect-error API keys are enabled per owner.
      enabled: true,
    },
  },
});
AuthModule.forRootAsync({
  // @ts-expect-error Static roles must be declared in features.
  useFactory: () => ({ user: { roles: { reader: [] } } }),
});

AuthModule.forRootAsync({
  features: {
    workspace: { enabled: true, permissions: ["project:read"] },
    oauthProvider: {
      enabled: true,
      // @ts-expect-error OAuth scopes must belong to the workspace catalog.
      allowedPermissions: ["project:write"],
    },
  },
  useFactory: () => ({}),
});
