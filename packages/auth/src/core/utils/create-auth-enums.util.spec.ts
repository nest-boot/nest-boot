import * as fc from "fast-check";

import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { createAuthEnums } from "./create-auth-enums.util.js";

/**
 * Lists the enum names contributed by a feature configuration.
 * @param features - Auth feature switches.
 * @returns Sorted enum names.
 */
function names(features: AuthFeatureOptions) {
  return createAuthEnums(features)
    .map(({ name }) => name)
    .sort();
}

it("omits disabled catalogs even before schema reachability is evaluated", () => {
  expect(names({})).toEqual(["UserPermission", "UserRole"]);
  expect(
    names({
      apiKey: { workspace: { enabled: true }, system: { enabled: true } },
    }),
  ).toEqual(names({}));
  expect(names({ admin: { enabled: true } })).toEqual([
    "SystemAccountPermission",
    "UserPermission",
    "UserRole",
  ]);
  expect(names({ apiKey: { user: { enabled: true } } })).toEqual([
    "UserApiKeyPermission",
    "UserPermission",
    "UserRole",
  ]);
});

it("registers workspace and system key permissions only with their management features", () => {
  const workspace = names({ workspace: { enabled: true } });
  expect(workspace).toContain("WorkspaceRole");
  expect(workspace).toContain("WorkspacePermission");
  expect(workspace).not.toContain("WorkspaceApiKeyPermission");
  expect(
    names({
      workspace: { enabled: true },
      admin: { enabled: true },
      apiKey: { workspace: { enabled: true }, system: { enabled: true } },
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

it("keeps user, workspace and delegated grants separate when applications share user options", async () => {
  const grants = fc.subarray([
    "report:read",
    "report:write",
    "report:share",
    "report:archive",
  ]);
  await fc.assert(
    fc.property(
      grants,
      grants,
      fc.boolean(),
      (userGrants, workspaceGrants, firstEnabled) => {
        const user = { permissions: userGrants };
        const delegated = workspaceGrants.slice(0, 1);
        for (const enabled of [firstEnabled, !firstEnabled]) {
          const enums = createAuthEnums({
            user,
            workspace: { enabled, permissions: workspaceGrants },
            apiKey: { user: { enabled: true }, workspace: { enabled: true } },
            oauthProvider: enabled
              ? { enabled, allowedPermissions: delegated }
              : { enabled: false },
          });
          const reportGrants = (name: string) => {
            const values = enums.find((entry) => entry.name === name)?.values;
            return (
              values &&
              Object.values(values)
                .map(({ value }) => value)
                .filter((value) => String(value).startsWith("report:"))
                .sort()
            );
          };
          expect(reportGrants("UserPermission")).toEqual(
            [...userGrants].sort(),
          );
          expect(reportGrants("UserApiKeyPermission")).toEqual(
            [
              ...new Set([...userGrants, ...(enabled ? workspaceGrants : [])]),
            ].sort(),
          );
          const workspace = enabled ? [...workspaceGrants].sort() : undefined;
          expect(reportGrants("WorkspacePermission")).toEqual(workspace);
          expect(reportGrants("WorkspaceApiKeyPermission")).toEqual(workspace);
          expect(reportGrants("OAuthScope")).toEqual(
            enabled ? delegated : undefined,
          );
        }
      },
    ),
  );
});
