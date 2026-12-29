import type { ConfigService } from "@nest-boot/config";
import type { BetterAuthOptions } from "better-auth";

import { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";
import type { SocialProviderId } from "../types/social-provider-id.type.js";
import { createSocialProviderConfig } from "./create-social-provider-config.util.js";

type SocialProvidersConfig = NonNullable<BetterAuthOptions["socialProviders"]>;

/**
 * Returns enabled social provider configurations.
 * @param configService - Nest Boot ConfigService instance.
 * @param disableSignUp - Whether provider-based registration is disabled.
 * @param options - Configuration for this operation.
 * @returns Enabled social provider configurations.
 */
export function createSocialProvidersConfig(
  configService: ConfigService,
  disableSignUp: boolean,
  options?: SocialProvidersConfig,
): SocialProvidersConfig | undefined {
  const providers = { ...options };
  for (const id of Object.keys(
    SOCIAL_PROVIDER_ENV_CONFIGS,
  ) as SocialProviderId[]) {
    const config = createSocialProviderConfig(
      configService,
      id,
      disableSignUp,
      options?.[id],
    );
    if (config) {
      Object.assign(providers, { [id]: config });
    }
  }
  return Object.keys(providers).length ? providers : undefined;
}
