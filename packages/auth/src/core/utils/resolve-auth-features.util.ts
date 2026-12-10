import type { AuthFeaturesOptions } from "../interfaces/auth-features-options.interface.js";
import type { ResolvedAuthFeatures } from "../interfaces/resolved-auth-features.interface.js";

/**
 * Resolves feature dependencies before provider, schema, and entity registration.
 * @param options - Options carrying the synchronous feature flags.
 * @param options.features - Features registered during module scanning.
 * @returns Enabled identity and credential features.
 * @throws {Error} When `features.apiKey.workspace` is enabled without `features.workspace`.
 */
export function resolveAuthFeatures(options?: {
  features?: AuthFeaturesOptions | undefined;
}): ResolvedAuthFeatures {
  const features = options?.features;
  const admin = features?.admin === true;
  const workspace = features?.workspace === true;
  const userApiKey = features?.apiKey?.user === true;
  const rawWorkspaceApiKey = features?.apiKey?.workspace === true;
  if (rawWorkspaceApiKey && !workspace) {
    throw new Error(
      "features.apiKey.workspace requires features.workspace: true",
    );
  }
  const workspaceApiKey = workspace && rawWorkspaceApiKey;
  const systemApiKey = features?.apiKey?.system === true;
  const systemApiKeyManagement = admin && systemApiKey;
  const apiKey = userApiKey || workspaceApiKey || systemApiKey;
  return {
    admin,
    workspace,
    systemAccount: admin || systemApiKey,
    userApiKey,
    workspaceApiKey,
    systemApiKey,
    systemApiKeyManagement,
    apiKey,
    apiKeyGraphQL: userApiKey || workspaceApiKey || systemApiKeyManagement,
  };
}
