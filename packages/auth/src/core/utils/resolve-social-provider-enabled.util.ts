import type { ConfigService } from "@nest-boot/config";

import { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";
import { SocialProviderId } from "../types/social-provider-id.type.js";

/**
 * Returns whether the provider is enabled by its configuration.
 * @param configService - Nest Boot ConfigService instance.
 * @param provider - Authentication provider identifier.
 * @returns Whether the provider is enabled by its configuration.
 */
export function resolveSocialProviderEnabled(
  configService: ConfigService,
  provider: SocialProviderId,
): boolean {
  const value = configService.get<string | boolean>(
    SOCIAL_PROVIDER_ENV_CONFIGS[provider].enabled,
  );

  return value === true || value === "true";
}
