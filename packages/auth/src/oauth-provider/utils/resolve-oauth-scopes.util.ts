import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { OAUTH_OFFLINE_ACCESS } from "../constants/oauth-provider.constants.js";

/**
 * @param options - Current application's provider configuration.
 * @returns Supported scopes in consent display order.
 */
export function resolveOAuthScopes(options: AuthModuleOptions): string[] {
  return [
    ...new Set([
      ...(options.features?.oauthProvider?.allowedPermissions ?? []),
      OAUTH_OFFLINE_ACCESS,
    ]),
  ];
}
