import type { ConfigService } from "@nest-boot/config";

import { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";
import { SocialProviderId } from "../types/social-provider-id.type.js";

/**
 * Returns whether either provider credential is configured in `ConfigService`.
 * @param configService - Nest Boot ConfigService instance.
 * @param provider - Authentication provider identifier.
 * @returns Whether either provider credential is configured in `ConfigService`.
 */
export function hasSocialProviderCredentialEnvConfig(
  configService: ConfigService,
  provider: SocialProviderId,
): boolean {
  const config = SOCIAL_PROVIDER_ENV_CONFIGS[provider];

  return (
    configService.get<string>(config.clientId) !== undefined ||
    configService.get<string>(config.clientSecret) !== undefined
  );
}
