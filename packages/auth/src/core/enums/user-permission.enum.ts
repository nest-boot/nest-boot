import { registerEnumType } from "@nest-boot/graphql";

import { createPermissionEnum } from "../../common/utils/create-permission-enum.util.js";
import { syncAuthEnumValuesMap } from "../../common/utils/sync-auth-enum-values-map.util.js";
import { DEFAULT_USER_PERMISSIONS } from "../constants/user.constants.js";

/** Original user permission value, before GraphQL enum serialization. */
export type UserPermission = string;

/** User permission enum names mapped to their original permission strings. */
export const UserPermission = createPermissionEnum(DEFAULT_USER_PERMISSIONS);

registerEnumType(UserPermission, {
  name: "UserPermission",
  description:
    "Platform-wide permissions that can be granted to user accounts via roles or explicit overrides.",
  valuesMap: syncAuthEnumValuesMap(UserPermission, "permission"),
});
