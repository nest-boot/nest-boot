import type { ConfigService } from "@nest-boot/config";
import type { BetterAuthOptions } from "better-auth";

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
  const githubConfig = createSocialProviderConfig(
    configService,
    "github",
    disableSignUp,
    options?.github,
  );
  const googleConfig = createSocialProviderConfig(
    configService,
    "google",
    disableSignUp,
    options?.google,
  );

  if (!options && !githubConfig && !googleConfig) {
    return undefined;
  }

  return {
    ...options,
    ...(githubConfig ? { github: githubConfig } : {}),
    ...(googleConfig ? { google: googleConfig } : {}),
  };
}
