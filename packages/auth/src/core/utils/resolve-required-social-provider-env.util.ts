import type { ConfigService } from "@nest-boot/config";

import { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";
import { SocialProviderId } from "../types/social-provider-id.type.js";
import { SocialProviderRequiredEnvKey } from "../types/social-provider-required-env-key.type.js";

/**
 * Returns nonempty value of the required provider credential.
 * @param configService - Nest Boot ConfigService instance.
 * @param provider - Authentication provider identifier.
 * @param key - Key identifying the requested configuration value.
 * @returns Nonempty value of the required provider credential.
 */
export function resolveRequiredSocialProviderEnv(
  configService: ConfigService,
  provider: SocialProviderId,
  key: SocialProviderRequiredEnvKey,
): string {
  const config = SOCIAL_PROVIDER_ENV_CONFIGS[provider];
  const name = config[key];
  const value = configService.get<string>(name);

  if (!value) {
    throw new Error(
      `${name} is required for ${config.displayName} auth.\n` +
        `Set ${name} environment variable, or set ${config.enabled}=false to disable ${config.displayName} auth.`,
    );
  }

  return value;
}
