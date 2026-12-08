import { registerEnumType } from "@nest-boot/graphql";

import { syncAuthEnumValuesMap } from "../../common/utils/sync-auth-enum-values-map.util.js";
import { DEFAULT_USER_ROLES } from "../constants/user.constants.js";

/** Original user role value; the catalog is configured at runtime. */
export type UserRole = string;

/** User role values populated from AuthModule configuration before schema generation. */
export const UserRole: Record<string, string> = Object.fromEntries(
  Object.keys(DEFAULT_USER_ROLES).map((role) => [role.toUpperCase(), role]),
);

registerEnumType(UserRole, {
  name: "UserRole",
  description: "Platform-level roles assignable to user accounts.",
  valuesMap: syncAuthEnumValuesMap(UserRole, "user-role"),
});
