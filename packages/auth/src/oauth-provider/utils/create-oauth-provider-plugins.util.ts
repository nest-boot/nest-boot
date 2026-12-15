import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { oauthProvider } from "@better-auth/oauth-provider";
import type { BetterAuthPlugin } from "better-auth";
import { APIError } from "better-auth/api";

import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import {
  consentWorkspace,
  OAUTH_OFFLINE_ACCESS,
} from "../constants/oauth-provider.constants.js";
import type { OAuthGrantService } from "../services/oauth-grant.service.js";
import type { ResolvedOAuthProviderOptions } from "../types/resolved-oauth-provider-options.type.js";
import { hasOAuthProvider } from "./has-oauth-provider.util.js";

/**
 * Configures Better Auth as the OAuth issuer for the configured resources.
 * @param options - Validated application configuration.
 * @param grants - Live membership and consent checks.
 * @param jwtPlugin - Signing plugin backed by the application key store.
 * @returns OAuth, client discovery and signing plugins.
 */
export function createOAuthProviderPlugins(
  options: AuthModuleOptions,
  grants?: OAuthGrantService,
  jwtPlugin?: BetterAuthPlugin,
): BetterAuthPlugin[] {
  if (!hasOAuthProvider(options) || !grants || !jwtPlugin) {
    throw new Error(
      "Missing OAuth provider configuration, grant service or JWT plugin",
    );
  }
  const {
    resources: policies,
    consentPage,
    allowedPermissions,
  }: ResolvedOAuthProviderOptions = options.oauthProvider;
  const identifiers = policies.map(({ identifier }) => identifier);
  const scopes = [...allowedPermissions, OAUTH_OFFLINE_ACCESS];
  return [
    jwtPlugin,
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
      // The extension receives the verified client and grant type before JWT
      // issuance and refresh rotation, including down-scoped refresh requests.
      extensions: [
        {
          claims: {
            accessToken: async ({
              user,
              client,
              grantType,
              referenceId,
              scopes,
              resources,
            }) => {
              if (
                !referenceId ||
                resources?.length !== 1 ||
                !identifiers.includes(resources[0])
              ) {
                throw new APIError("FORBIDDEN", {
                  message: "Missing OAuth grant",
                });
              }
              return {
                member_id: await grants.authorize(user?.id, scopes, {
                  memberId: referenceId,
                  resource: resources[0],
                  clientId: client.clientId,
                  refresh: grantType === "refresh_token",
                }),
              };
            },
          },
        },
      ],
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
  ];
}
