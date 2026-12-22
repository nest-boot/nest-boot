import { normalizeApiKeyPermissions } from "./normalize-api-key-permissions.util.js";
import { resolveApiKeyPermissionCatalog } from "./resolve-api-key-permission-catalog.util.js";

describe("API key catalog snapshots", () => {
  it("omits workspace grants from system options when workspaces are disabled", () => {
    const catalog = resolveApiKeyPermissionCatalog({}, "systemAccount");
    expect(catalog.permissions).toEqual([
      "admin.user:read",
      "admin.user:update",
      "admin.user:delete",
    ]);
    expect(catalog.allowed).toEqual(catalog.permissions);
  });

  it.each(["user", "member", "systemAccount"] as const)(
    "normalizes %s grants with defaults and explicit empty values",
    (scope) => {
      const permission =
        scope === "member" ? "workspace:update" : "admin.user:read";
      const options = {
        features: {
          workspace: { enabled: true },
          apiKey: {
            [scope === "member"
              ? "workspace"
              : scope === "systemAccount"
                ? "system"
                : scope]: {
              enabled: true,
              allowedPermissions: [permission],
              defaultPermissions: [permission],
            },
          },
        },
      };
      expect(normalizeApiKeyPermissions(options, scope, undefined)).toEqual([
        permission,
      ]);
      expect(normalizeApiKeyPermissions(options, scope, null)).toEqual([]);
      expect(normalizeApiKeyPermissions(options, scope, [])).toEqual([]);
      expect(() =>
        normalizeApiKeyPermissions(options, scope, [permission, permission]),
      ).toThrow("duplicate permissions");
      expect(() =>
        normalizeApiKeyPermissions(options, scope, [
          scope === "systemAccount" ? "admin.user:delete" : "workspace:delete",
        ]),
      ).toThrow("configured allowedPermissions");
      expect(() =>
        normalizeApiKeyPermissions(options, scope, ["UNKNOWN"]),
      ).toThrow();
    },
  );

  it("reuses immutable catalogs and isolates scopes and module configurations", () => {
    const options = {
      features: {
        workspace: { enabled: true },
        apiKey: {
          user: {
            enabled: true,
            allowedPermissions: [],
            defaultPermissions: [],
          },
          workspace: {
            enabled: true,
            allowedPermissions: ["workspace:update"],
            defaultPermissions: ["workspace:update"],
          },
        },
      },
    };
    const user = resolveApiKeyPermissionCatalog(options, "user");
    const workspace = resolveApiKeyPermissionCatalog(options, "member");
    expect(resolveApiKeyPermissionCatalog(options, "member")).toBe(workspace);
    expect(user.allowed).toEqual([]);
    expect(workspace.allowed).toEqual(["workspace:update"]);
    expect(workspace.defaults).toEqual(["workspace:update"]);
    for (const value of [
      workspace,
      workspace.permissions,
      workspace.allowed,
      workspace.defaults,
    ]) {
      expect(Object.isFrozen(value)).toBe(true);
    }
    options.features.apiKey.workspace.defaultPermissions.push(
      "workspace:delete",
    );
    expect(workspace.defaults).toEqual(["workspace:update"]);
    expect(
      resolveApiKeyPermissionCatalog(
        { features: { workspace: { enabled: true } } },
        "user",
      ).allowed,
    ).toContain("admin.user:read");
  });
});
