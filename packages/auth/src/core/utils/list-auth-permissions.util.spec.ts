import { BadRequestException } from "@nestjs/common";

import { assertAuthPermissionSubset } from "./assert-auth-permission-subset.util.js";
import { assertAuthRolePermissions } from "./assert-auth-role-permissions.util.js";
import { assertAuthRolesExist } from "./assert-auth-roles-exist.util.js";
import { normalizeAuthPermissions } from "./normalize-auth-permissions.util.js";
import { normalizeAuthRoles } from "./normalize-auth-roles.util.js";
import { resolveAuthPermissions } from "./resolve-auth-permissions.util.js";

describe("assertAuthRolesExist", () => {
  it("accepts configured role names", () => {
    expect(() => {
      assertAuthRolesExist(
        { admin: [], user: [] },
        ["admin", "user"],
        "user.adminRoles",
      );
    }).not.toThrow();
  });
  it("rejects unknown configured role names", () => {
    expect(() => {
      assertAuthRolesExist({ user: [] }, ["admin"], "user.adminRoles");
    }).toThrow('user.adminRoles references unknown role "admin"');
  });
  it.each(["constructor", "toString"])(
    "rejects inherited lifecycle role %s",
    (role) => {
      expect(() => {
        assertAuthRolesExist({ user: [] }, [role], "user.adminRoles");
      }).toThrow(`user.adminRoles references unknown role "${role}"`);
    },
  );
});

describe("role assignment", () => {
  it.each(["constructor", "toString"])(
    "rejects inherited assigned role %s",
    (role) => {
      expect(() => normalizeAuthRoles([role], { user: [] })).toThrow(
        `Unknown role: ${role}`,
      );
    },
  );
  it("ignores inherited role names when resolving persisted assignments", () => {
    expect(
      resolveAuthPermissions(["toString", "user"], ["profile:update"], {
        user: ["profile:read"],
      }),
    ).toEqual(["profile:read", "profile:update"]);
  });
});

describe("normalizeAuthPermissions", () => {
  const availablePermissions = ["project:read", "project:update"];
  it("returns valid permissions without changing their order", () => {
    expect(
      normalizeAuthPermissions(
        ["project:update", "project:read"],
        availablePermissions,
        "Workspace member",
      ),
    ).toEqual(["project:update", "project:read"]);
  });
  it.each([
    [[""], "permissions must contain non-empty strings"],
    [[" project:read"], "permissions must contain non-empty strings"],
    [
      ["project:read", "project:read"],
      "contains duplicate permissions: project:read",
    ],
    [["project:delete"], "contains unknown permissions: project:delete"],
    [["Project:read"], "contains unknown permissions: Project:read"],
    [["project:READ"], "contains unknown permissions: project:READ"],
  ] as const)("rejects invalid permission input %#", (permissions, message) => {
    expect(() =>
      normalizeAuthPermissions(
        permissions,
        availablePermissions,
        "Workspace member",
      ),
    ).toThrow(new BadRequestException(`Workspace member ${message}`));
  });
  it("preserves arbitrary configured identifiers and distinguishes case variants", () => {
    const permissions = [
      "User:read",
      "user:read",
      "user:READ",
      "EXPORT",
      "\u9879\u76ee/\u8bfb\u53d6",
    ];
    expect(normalizeAuthPermissions(permissions, permissions, "User")).toEqual(
      permissions,
    );
    expect(
      resolveAuthPermissions(["Admin"], ["user:READ", "User:read"], {
        Admin: ["User:read", "user:read"],
      }),
    ).toEqual(["User:read", "user:read", "user:READ"]);
  });
  it("compares permission ceilings by exact strings", () => {
    expect(() => {
      assertAuthPermissionSubset(
        ["User:read"],
        ["User:read"],
        "API key",
        "features.apiKey.user.allowedPermissions",
      );
    }).not.toThrow();
    expect(() => {
      assertAuthPermissionSubset(
        ["User:read"],
        ["user:read"],
        "API key",
        "features.apiKey.user.allowedPermissions",
      );
    }).toThrow(
      "contains permissions outside features.apiKey.user.allowedPermissions: User:read",
    );
  });
});

describe("auth-names.util.spec.ts", () => {
  describe("auth configuration names", () => {
    it.each([
      "Owner",
      "team_admin",
      "admin-",
      "super--admin",
      "super---admin",
      "2admin",
      "_admin",
      "true",
      "false",
      "null",
      "admin\n",
      "",
    ])("rejects role %j", (role) => {
      expect(() => {
        assertAuthRolePermissions({ [role]: [] }, [], "user");
      }).toThrow("Invalid user role name");
    });
    it.each([
      "User:read",
      "user:Read",
      "read",
      "user:",
      ":read",
      "user:read:",
      "user:read:bad_scope",
      "workspace:read:all",
      "report:read:own-team",
      "Admin.user:read",
      "admin..user:read",
      "admin.user.extra:read",
      "admin.:read",
      ".user:read",
      "user:admin.read",
      "user:read:all:extra",
      "user:read\n",
      "2user:read",
      "user:_read",
      "api_key:read",
      "user:set_role",
      "api-key-:read",
      "user:read-",
      "api--key:read",
      "api---key:read",
      "user:set--role",
      "user:set---role",
    ])("rejects permission %j", (permission) => {
      expect(() => {
        assertAuthRolePermissions({ user: [] }, [permission], "user");
      }).toThrow("Invalid user permission name");
    });
    it.each(["admin.workspace:read", "my-app.report:read-own"])(
      "accepts namespaced permission %s",
      (permission) => {
        assertAuthRolePermissions({ user: [permission] }, [permission], "user");
      },
    );
    it("reserves admin permissions for the platform catalog", () => {
      expect(() => {
        assertAuthRolePermissions({}, ["admin.workspace:read"], "workspace");
      }).toThrow("Invalid workspace permission");
      assertAuthRolePermissions({}, ["billing.invoice:read"], "workspace");
    });
    it("accepts exact lowercase identifiers", () => {
      expect(() => {
        assertAuthRolePermissions(
          { "super-admin": ["api-key:set-role"], "admin-2": ["v2:read-1"] },
          ["api-key:set-role", "v2:read-1"],
          "user",
        );
      }).not.toThrow();
    });
  });
});
