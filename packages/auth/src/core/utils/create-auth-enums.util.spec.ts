import type { DynamicEnumType } from "@nest-boot/graphql";
import * as fc from "fast-check";

import { SystemAccountPermission } from "../../admin/enums/system-account-permission.enum.js";
import { SystemApiKeyPermission } from "../../api-key/enums/system-api-key-permission.enum.js";
import { UserApiKeyPermission } from "../../api-key/enums/user-api-key-permission.enum.js";
import { WorkspaceApiKeyPermission } from "../../api-key/enums/workspace-api-key-permission.enum.js";
import { OAuthScope } from "../../oauth-provider/enums/oauth-scope.enum.js";
import { WorkspaceInvitationStatus } from "../../workspace/enums/workspace-invitation-status.enum.js";
import { WorkspaceMemberStatus } from "../../workspace/enums/workspace-member-status.enum.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { WorkspacePermission } from "../../workspace/enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../../workspace/enums/workspace-role.enum.js";
import { UserPermission } from "../enums/user-permission.enum.js";
import { UserRole } from "../enums/user-role.enum.js";
import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { createAuthEnums } from "./create-auth-enums.util.js";

const expectCatalogs = (
  features: AuthFeatureOptions,
  ...extra: DynamicEnumType[]
) => {
  const types = createAuthEnums(features)
    .filter((entry) => "values" in entry)
    .map(({ type }) => type);
  const expected = [UserPermission, UserRole, ...extra];
  expect(types).toHaveLength(expected.length);
  for (const type of expected) {
    expect(types).toContain(type);
  }
};

it("omits disabled catalogs even before schema reachability is evaluated", () => {
  expectCatalogs({});
  expectCatalogs({
    apiKey: { workspace: { enabled: true }, system: { enabled: true } },
  });
  expectCatalogs({ admin: { enabled: true } }, SystemAccountPermission);
  expectCatalogs({ apiKey: { user: { enabled: true } } }, UserApiKeyPermission);
});

it("registers workspace and system key permissions only with their management features", () => {
  const staticEnums = [
    WorkspaceInvitationStatus,
    WorkspaceMemberStatus,
    WorkspaceMemberType,
  ];
  const enabled = createAuthEnums({ workspace: { enabled: true } });
  const disabled = createAuthEnums({});
  for (const type of staticEnums) {
    expect(enabled).toContain(type);
    expect(disabled).not.toContain(type);
  }
  expectCatalogs(
    { workspace: { enabled: true } },
    WorkspaceRole,
    WorkspacePermission,
  );
  expectCatalogs(
    {
      workspace: { enabled: true },
      admin: { enabled: true },
      apiKey: { workspace: { enabled: true }, system: { enabled: true } },
    },
    WorkspaceRole,
    WorkspacePermission,
    WorkspaceApiKeyPermission,
    SystemAccountPermission,
    SystemApiKeyPermission,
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
          const reportGrants = (type: DynamicEnumType) => {
            const values = enums
              .filter((entry) => "values" in entry)
              .find((entry) => entry.type === type)?.values;
            return (
              values &&
              Object.values(values)
                .map(({ value }) => value)
                .filter((value) => String(value).startsWith("report:"))
                .sort()
            );
          };
          expect(reportGrants(UserPermission)).toEqual([...userGrants].sort());
          expect(reportGrants(UserApiKeyPermission)).toEqual(
            [
              ...new Set([...userGrants, ...(enabled ? workspaceGrants : [])]),
            ].sort(),
          );
          const workspace = enabled ? [...workspaceGrants].sort() : undefined;
          expect(reportGrants(WorkspacePermission)).toEqual(workspace);
          expect(reportGrants(WorkspaceApiKeyPermission)).toEqual(workspace);
          expect(reportGrants(OAuthScope)).toEqual(
            enabled ? delegated : undefined,
          );
        }
      },
    ),
  );
});
