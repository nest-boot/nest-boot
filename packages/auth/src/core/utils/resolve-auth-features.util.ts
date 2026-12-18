import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";

/**
 * Resolves feature dependencies before provider, schema and entity registration.
 * @param options - Immutable authentication configuration.
 * @returns Enabled identity and credential features.
 */
export function resolveAuthFeatures(options: AuthFeatureOptions = {}) {
  const admin = options.admin?.enabled === true;
  const workspace = options.workspace?.enabled === true;
  const userApiKey = options.apiKey?.user?.enabled === true;
  const workspaceApiKey =
    workspace && options.apiKey?.workspace?.enabled === true;
  const systemApiKey = options.apiKey?.system?.enabled === true;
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
  };
}
