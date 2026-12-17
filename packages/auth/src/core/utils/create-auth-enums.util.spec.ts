import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { createAuthEnums } from "./create-auth-enums.util.js";

/**
 * Lists the enum names contributed by a feature configuration.
 * @param features - Auth feature switches.
 * @returns Sorted enum names.
 */
function names(features: AuthFeatureOptions) {
  return createAuthEnums({ features })
    .map(({ name }) => name)
    .sort();
}

it("omits disabled catalogs even before schema reachability is evaluated", () => {
  expect(names({})).toEqual(["UserPermission", "UserRole"]);
  expect(
    names({ apiKey: { enabled: true, workspace: true, system: true } }),
  ).toEqual(names({}));
  expect(names({ admin: true })).toEqual([
    "SystemAccountPermission",
    "UserPermission",
    "UserRole",
  ]);
  expect(
    names({ oauthProvider: true, apiKey: { enabled: true, user: true } }),
  ).toEqual([
    "OAuthScope",
    "UserApiKeyPermission",
    "UserPermission",
    "UserRole",
  ]);
});

it("registers workspace and system key permissions only with their management features", () => {
  const workspace = names({ workspace: true });
  expect(workspace).toContain("WorkspaceRole");
  expect(workspace).toContain("WorkspacePermission");
  expect(workspace).not.toContain("WorkspaceApiKeyPermission");
  expect(
    names({
      workspace: true,
      admin: true,
      apiKey: { enabled: true, workspace: true, system: true },
    }),
  ).toEqual(
    [
      ...workspace,
      "WorkspaceApiKeyPermission",
      "SystemAccountPermission",
      "SystemApiKeyPermission",
    ].sort(),
  );
});
