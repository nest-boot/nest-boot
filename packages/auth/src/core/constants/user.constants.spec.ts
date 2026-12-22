import { describe, expect, it } from "vitest";

import {
  DEFAULT_USER_ADMIN_ROLES,
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLE,
  DEFAULT_USER_ROLES,
} from "./user.constants.js";

describe("DEFAULT_USER_ROLES", () => {
  it("declares default and administrative role names", () => {
    expect(DEFAULT_USER_ROLE).toBe("user");
    expect(DEFAULT_USER_ADMIN_ROLES).toEqual(["admin"]);
  });

  it("declares the complete default user permission catalog", () => {
    expect(DEFAULT_USER_PERMISSIONS).toContain("admin.user:set-roles");
    expect(DEFAULT_USER_PERMISSIONS).toContain("admin.session:revoke");
  });

  it("grants administration to admins and explicit workspace creation to users", () => {
    expect(DEFAULT_USER_ROLES).toEqual({
      admin: [
        "admin.user:create",
        "admin.user:read",
        "admin.user:set-roles",
        "admin.user:set-permissions",
        "admin.user:ban",
        "admin.user:impersonate",
        "admin.user:impersonate-admin",
        "admin.user:delete",
        "admin.user:set-password",
        "admin.user:set-email",
        "admin.user:update",
        "admin.session:read",
        "admin.session:revoke",
        "user-api-key:read",
        "user-api-key:write",
        "workspace:create",
        "admin.workspace:read",
        "admin.workspace:update",
        "admin.workspace:delete",
        "admin.system-account:read",
        "admin.system-account:write",
        "admin.system-account-api-key:read",
        "admin.system-account-api-key:write",
      ],
      user: ["workspace:create"],
    });
  });
});
