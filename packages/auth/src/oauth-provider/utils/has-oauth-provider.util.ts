import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import type { ResolvedOAuthProviderOptions } from "../types/resolved-oauth-provider-options.type.js";

/**
 * Checks whether the enabled provider has normalized resources and a consent page.
 * @param options - Resolved module options.
 * @returns Whether the provider is configured for HTTP requests.
 */
export function hasOAuthProvider(
  options: AuthModuleOptions,
): options is AuthModuleOptions & {
  oauthProvider: ResolvedOAuthProviderOptions;
} {
  return !!(
    options.features?.oauthProvider &&
    options.oauthProvider?.resources?.length &&
    options.oauthProvider.resources.every(
      (entry) => typeof entry !== "string",
    ) &&
    options.oauthProvider.consentPage
  );
}
