import { GenericOAuthProviderConfig } from "../types/generic-oauth-provider-config.type.js";
import { isEnvTrue } from "./is-env-true.util.js";
import { resolveOidcPrompt } from "./resolve-oidc-prompt.util.js";
import { resolveOidcScopes } from "./resolve-oidc-scopes.util.js";
import { resolveRequiredOidcEnv } from "./resolve-required-oidc-env.util.js";

/**
 * Returns environment-derived OIDC configuration, or undefined when disabled.
 * @param disableSignUp - Whether provider-based registration is disabled.
 * @returns Environment-derived OIDC configuration, or undefined when disabled.
 */
export function createOidcConfig(
  disableSignUp: boolean,
): GenericOAuthProviderConfig | undefined {
  if (!isEnvTrue("AUTH_OIDC_ENABLED")) {
    return undefined;
  }

  return {
    providerId: "oidc",
    clientId: resolveRequiredOidcEnv("AUTH_OIDC_CLIENT_ID"),
    clientSecret: resolveRequiredOidcEnv("AUTH_OIDC_CLIENT_SECRET"),
    discoveryUrl: resolveRequiredOidcEnv("AUTH_OIDC_DISCOVERY_URL"),
    prompt: resolveOidcPrompt(),
    scopes: resolveOidcScopes(),
    disableSignUp: disableSignUp || isEnvTrue("AUTH_OIDC_DISABLE_SIGN_UP"),
  };
}
