import {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "../../core/constants/user.constants.js";
import { resolveAuthCatalog } from "./resolve-auth-catalog.util.js";

describe("additive auth configuration", () => {
  it("reuses deeply immutable catalogs without leaking between configurations or scopes", () => {
    const configured = {
      permissions: ["article:read"],
      roles: { editor: ["article:read"] },
    };
    const first = resolveAuthCatalog(
      { features: { workspace: { enabled: true }, user: configured } },
      "user",
    );
    expect(
      resolveAuthCatalog(
        { features: { workspace: { enabled: true }, user: configured } },
        "user",
      ),
    ).toBe(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.permissions)).toBe(true);
    expect(Object.isFrozen(first.roles)).toBe(true);
    expect(Object.isFrozen(first.roles.editor)).toBe(true);
    expect(
      resolveAuthCatalog(
        { features: { workspace: { ...configured, enabled: true } } },
        "workspace",
      ),
    ).not.toBe(first);
    expect(
      resolveAuthCatalog(
        {
          features: {
            workspace: { enabled: true },
            user: { permissions: ["other:read"] },
          },
        },
        "user",
      ).permissions,
    ).not.toContain("article:read");
    configured.roles.editor.push("article:write");
    expect(first.roles.editor).toEqual(["article:read"]);
  });
  it("extends permission catalogs and same-name roles while preserving built-in roles", () => {
    const options = {
      features: {
        workspace: { enabled: true },
        user: {
          permissions: ["article:read", "admin.user:read"],
          roles: { admin: ["article:read"], editor: ["article:read"] },
        },
      },
    };
    const result = resolveAuthCatalog(options, "user");
    expect(result.permissions).toEqual([
      ...DEFAULT_USER_PERMISSIONS,
      "article:read",
    ]);
    expect(result.roles).toEqual({
      ...DEFAULT_USER_ROLES,
      admin: [...DEFAULT_USER_ROLES.admin, "article:read"],
      editor: ["article:read"],
    });
    expect(options.features.user.roles.admin).toEqual(["article:read"]);
    expect(options.features.user.permissions).toEqual([
      "article:read",
      "admin.user:read",
    ]);
  });
  it.each(["user", "workspace"] as const)(
    "treats empty %s additions as unchanged defaults and never automatically grants custom permissions",
    (scope) => {
      expect(
        resolveAuthCatalog(
          {
            features: {
              workspace: { enabled: true },
              [scope]: {
                ...(scope === "workspace" && { enabled: true }),
                permissions: [],
                roles: {},
              },
            },
          },
          scope,
        ),
      ).toEqual(
        resolveAuthCatalog(
          { features: { workspace: { enabled: true } } },
          scope,
        ),
      );
      const result = resolveAuthCatalog(
        {
          features: {
            workspace: { enabled: true },
            [scope]: {
              ...(scope === "workspace" && { enabled: true }),
              permissions: ["article:read"],
            },
          },
        },
        scope,
      );
      for (const permissions of Object.values(result.roles)) {
        expect(permissions).not.toContain("article:read");
      }
    },
  );
});

describe("optional workspace behavior", () => {
  it("isolates cached user catalogs across enabled and disabled workspace configurations", () => {
    const user = { permissions: ["report:read"] };
    const disabled = resolveAuthCatalog({ features: { user } }, "user");
    const enabled = resolveAuthCatalog(
      { features: { workspace: { enabled: true }, user } },
      "user",
    );
    expect(enabled.permissions).toContain("workspace:create");
    expect(disabled.permissions).not.toContain("workspace:create");
    expect(enabled.permissions).toContain("admin.workspace:read");
    expect(disabled.permissions).not.toContain("admin.workspace:read");
    expect(disabled.roles.admin).not.toContain("admin.workspace:update");
    expect(resolveAuthCatalog({ features: { user } }, "user")).toBe(disabled);
  });
});
