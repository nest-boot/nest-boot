import { registerEnumType } from "@nest-boot/graphql";

import { DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS } from "../../api-key/constants/system-account.constants.js";
import { createPermissionEnum } from "../../common/utils/create-permission-enum.util.js";
import { syncAuthEnumValuesMap } from "../../common/utils/sync-auth-enum-values-map.util.js";

/** Stored permission value for a platform system account and its keys. */
export type SystemAccountPermission = string;
/** GraphQL names for explicit platform permission grants. */
export const SystemAccountPermission = createPermissionEnum(
  DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS,
);
registerEnumType(SystemAccountPermission, {
  name: "SystemAccountPermission",
  description:
    "Platform-level permissions that can be granted to non-interactive system accounts.",
  valuesMap: syncAuthEnumValuesMap(SystemAccountPermission, "permission"),
});
