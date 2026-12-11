import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";

/**
 * Resolves feature dependencies before provider, schema and entity registration.
 * @param options - Immutable authentication configuration.
 * @returns Enabled identity and credential features.
 */
export function resolveAuthFeatures(options: AuthFeatureOptions = {}) {
  const admin = options.admin === true;
  const workspace = options.workspace === true;
  const keys = options.apiKey?.enabled === true;
  const userApiKey = keys && options.apiKey?.user === true;
  const workspaceApiKey =
    keys && workspace && options.apiKey?.workspace === true;
  const systemApiKey = keys && options.apiKey?.system === true;
  const systemApiKeyManagement = admin && systemApiKey;
  return {
    admin,
    workspace,
    systemAccount: admin || systemApiKey,
    userApiKey,
    workspaceApiKey,
    systemApiKey,
    systemApiKeyManagement,
    apiKey: userApiKey || workspaceApiKey || systemApiKey,
    apiKeyGraphQL: userApiKey || workspaceApiKey || systemApiKeyManagement,
  };
}
