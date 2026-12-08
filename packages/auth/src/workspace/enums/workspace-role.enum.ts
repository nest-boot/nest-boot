import { registerEnumType } from "@nest-boot/graphql";

import { syncAuthEnumValuesMap } from "../../common/utils/sync-auth-enum-values-map.util.js";
import { DEFAULT_WORKSPACE_ROLES } from "../constants/workspace.constants.js";

/** Original workspace role value; the catalog is configured at runtime. */
export type WorkspaceRole = string;

/** Workspace role values populated from AuthModule configuration before schema generation. */
export const WorkspaceRole: Record<string, string> = Object.fromEntries(
  Object.keys(DEFAULT_WORKSPACE_ROLES).map((role) => [
    role.toUpperCase(),
    role,
  ]),
);

registerEnumType(WorkspaceRole, {
  name: "WorkspaceRole",
  description:
    "Workspace-scoped roles assignable to workspace members and invitations.",
  valuesMap: syncAuthEnumValuesMap(WorkspaceRole, "workspace-role"),
});
