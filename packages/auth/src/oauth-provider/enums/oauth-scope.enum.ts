import { registerEnumType } from "@nest-boot/graphql";

import { createPermissionEnum } from "../../common/utils/create-permission-enum.util.js";
import { syncAuthEnumValuesMap } from "../../common/utils/sync-auth-enum-values-map.util.js";
import { OAUTH_OFFLINE_ACCESS } from "../constants/oauth-provider.constants.js";

/** Original scope string used in OAuth requests. */
export type OAuthScope = string;

/** Populated from the provider's configured permissions before schema generation. */
export const OAuthScope = createPermissionEnum([OAUTH_OFFLINE_ACCESS]);

registerEnumType(OAuthScope, {
  name: "OAuthScope",
  description: "Scopes supported by the workspace OAuth provider.",
  valuesMap: syncAuthEnumValuesMap(OAuthScope, "permission"),
});
