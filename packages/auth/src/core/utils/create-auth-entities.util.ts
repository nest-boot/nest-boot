import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { SystemApiKeyEntity } from "../../api-key/entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import { createBaseApiKeySchema } from "../../api-key/utils/create-base-api-key-schema.util.js";
import { oauthProviderEntityMap } from "../../oauth-provider/constants/oauth-provider-entity-map.constants.js";
import { workspaceEntityMap } from "../constants/auth-entity-map.constants.js";
import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Selects optional entities in addition to the core identity models.
 * @param options - Features declared by the application.
 * @returns Entities and API-key mappings for the enabled owners.
 */
export function createAuthEntities(options: AuthFeatureOptions) {
  const features = resolveAuthFeatures(options);
  return [
    ...(options.oauthProvider?.enabled
      ? Object.values(oauthProviderEntityMap)
      : []),
    ...(features.apiKey
      ? [
          createBaseApiKeySchema({
            user: features.userApiKey,
            workspace: features.workspaceApiKey,
            system: features.systemApiKey,
          }),
          ApiKey,
          ...(features.userApiKey ? [UserApiKeyEntity] : []),
          ...(features.workspaceApiKey ? [WorkspaceApiKeyEntity] : []),
          ...(features.systemApiKey ? [SystemApiKeyEntity] : []),
        ]
      : []),
    ...(features.systemAccount ? [SystemAccount] : []),
    ...(features.workspace ? Object.values(workspaceEntityMap) : []),
  ];
}
