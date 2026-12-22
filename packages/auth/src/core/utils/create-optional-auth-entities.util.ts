import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { SystemApiKey } from "../../api-key/entities/system-api-key.entity.js";
import { UserApiKey } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../../api-key/entities/workspace-api-key.entity.js";
import { createApiKeySchema } from "../../api-key/utils/create-api-key-schema.util.js";
import { oauthProviderEntityMap } from "../../oauth-provider/constants/oauth-provider-entity-map.constants.js";
import { workspaceEntityMap } from "../constants/auth-entity-map.constants.js";
import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Selects optional entities in addition to the core identity models.
 * @param options - Features declared by the application.
 * @returns Entities and API-key mappings for the enabled owners.
 */
export function createOptionalAuthEntities(options: AuthFeatureOptions) {
  const features = resolveAuthFeatures(options);
  return [
    ...(options.oauthProvider?.enabled
      ? Object.values(oauthProviderEntityMap)
      : []),
    ...(features.apiKey
      ? [
          createApiKeySchema({
            user: features.userApiKey,
            workspace: features.workspaceApiKey,
            system: features.systemApiKey,
          }),
          ...(features.userApiKey ? [UserApiKey] : []),
          ...(features.workspaceApiKey ? [WorkspaceApiKey] : []),
          ...(features.systemApiKey ? [SystemApiKey] : []),
        ]
      : []),
    ...(features.systemAccount ? [SystemAccount] : []),
    ...(features.workspace ? Object.values(workspaceEntityMap) : []),
  ];
}
