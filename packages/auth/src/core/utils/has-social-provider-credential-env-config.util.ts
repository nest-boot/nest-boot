import { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";
import { SocialProviderId } from "../types/social-provider-id.type.js";

/**
 * Returns whether either provider credential is configured in the environment.
 * @param provider - Authentication provider identifier.
 * @returns Whether either provider credential is configured in the environment.
 */
export function hasSocialProviderCredentialEnvConfig(
  provider: SocialProviderId,
): boolean {
  const config = SOCIAL_PROVIDER_ENV_CONFIGS[provider];

  return (
    process.env[config.clientId] !== undefined ||
    process.env[config.clientSecret] !== undefined
  );
}
