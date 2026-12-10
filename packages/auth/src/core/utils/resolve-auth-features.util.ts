import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Resolves feature dependencies before provider, schema and entity registration.
 * @param options - Immutable authentication configuration.
 * @returns Enabled identity and credential features.
 */
export function resolveAuthFeatures(
  options: Pick<AuthModuleOptions, "admin" | "workspace" | "apiKey">,
) {
  const admin = options.admin?.enabled === true;
  const workspace = options.workspace?.enabled === true;
  const keys = options.apiKey?.enabled === true;
  const userApiKey = keys && options.apiKey?.user?.enabled === true;
  const workspaceApiKey =
    keys && workspace && options.apiKey?.workspace?.enabled === true;
  const systemApiKey = keys && options.apiKey?.system?.enabled === true;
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
