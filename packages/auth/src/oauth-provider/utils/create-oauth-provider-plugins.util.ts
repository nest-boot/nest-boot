import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { oauthProvider } from "@better-auth/oauth-provider";
import type { BetterAuthPlugin } from "better-auth";

import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import {
  consentWorkspace,
  OAUTH_OFFLINE_ACCESS,
  OAUTH_TOKEN_PREFIX,
} from "../constants/oauth-provider.constants.js";
import type { OAuthGrantService } from "../services/oauth-grant.service.js";
import type { ResolvedOAuthProviderOptions } from "../types/resolved-oauth-provider-options.type.js";
import { hasOAuthProvider } from "./has-oauth-provider.util.js";

/**
 * Configures Better Auth as the OAuth issuer for the configured resources.
 * @param options - Validated application configuration.
 * @param grants - Live membership and consent checks.
 * @returns OAuth and client discovery plugins.
 */
export function createOAuthProviderPlugins(
  options: AuthModuleOptions,
  grants?: OAuthGrantService,
): BetterAuthPlugin[] {
  if (!hasOAuthProvider(options) || !grants) {
    throw new Error("Missing OAuth provider configuration or grant service");
  }
  const {
    resources: policies,
    consentPage,
    allowedPermissions,
  }: ResolvedOAuthProviderOptions = options.oauthProvider;
  const identifiers = policies.map(({ identifier }) => identifier);
  const scopes = [...allowedPermissions, OAUTH_OFFLINE_ACCESS];
  return [
    oauthProvider({
      resources: [...policies],
      resourceSeedMode: "overwrite",
      clientRegistrationDefaultResources: identifiers,
      loginPage: consentPage,
      consentPage,
      scopes,
      grantTypes: ["authorization_code", "refresh_token"],
      accessTokenExpiresIn: 900,
      postLogin: {
        page: consentPage,
        shouldRedirect: () => !consentWorkspace.getStore(),
        consentReferenceId: ({ user, scopes }) =>
          grants.authorize(user.id, scopes),
      },
      disableJwtPlugin: true,
      prefix: OAUTH_TOKEN_PREFIX,
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
  ];
}
