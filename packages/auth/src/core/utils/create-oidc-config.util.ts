import type { ConfigService } from "@nest-boot/config";

import { GenericOAuthProviderConfig } from "../types/generic-oauth-provider-config.type.js";
import { isEnvTrue } from "./is-env-true.util.js";
import { resolveOidcPrompt } from "./resolve-oidc-prompt.util.js";
import { resolveOidcScopes } from "./resolve-oidc-scopes.util.js";
import { resolveRequiredOidcEnv } from "./resolve-required-oidc-env.util.js";

/**
 * Returns `ConfigService`-derived OIDC configuration, or undefined when disabled.
 * @param configService - Nest Boot ConfigService instance.
 * @param disableSignUp - Whether provider-based registration is disabled.
 * @returns `ConfigService`-derived OIDC configuration, or undefined when disabled.
 */
export function createOidcConfig(
  configService: ConfigService,
  disableSignUp: boolean,
): GenericOAuthProviderConfig | undefined {
  if (!isEnvTrue(configService, "AUTH_OIDC_ENABLED")) {
    return undefined;
  }

  return {
    providerId: "oidc",
    clientId: resolveRequiredOidcEnv(configService, "AUTH_OIDC_CLIENT_ID"),
    clientSecret: resolveRequiredOidcEnv(
      configService,
      "AUTH_OIDC_CLIENT_SECRET",
    ),
    discoveryUrl: resolveRequiredOidcEnv(
      configService,
      "AUTH_OIDC_DISCOVERY_URL",
    ),
    prompt: resolveOidcPrompt(configService),
    scopes: resolveOidcScopes(configService),
    disableSignUp:
      disableSignUp || isEnvTrue(configService, "AUTH_OIDC_DISABLE_SIGN_UP"),
  };
}
