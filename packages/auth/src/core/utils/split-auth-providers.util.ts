import type { BetterAuthOptions } from "better-auth";
import { socialProviderList } from "better-auth/social-providers";

import type { AuthModuleProvider } from "../types/auth-module-provider.type.js";
import type { GenericOAuthProviderConfig } from "../types/generic-oauth-provider-config.type.js";

const BUILT_IN_PROVIDER_IDS = new Set<string>(socialProviderList);

type SocialProvidersConfig = NonNullable<BetterAuthOptions["socialProviders"]>;

interface SplitAuthProvidersResult {
  genericOAuthProviders: GenericOAuthProviderConfig[];
  socialProviders: SocialProvidersConfig | undefined;
}

/**
 * Splits the unified public provider list into Better Auth configurations.
 * @param providers - Dependency injection providers to register.
 * @returns Providers separated into built-in social and generic OAuth configurations.
 */
export function splitAuthProviders(
  providers: readonly AuthModuleProvider[] = [],
): SplitAuthProvidersResult {
  const providerIds = new Set<string>();
  const genericOAuthProviders: GenericOAuthProviderConfig[] = [];
  const socialProviders: Record<string, unknown> = {};

  for (const provider of providers) {
    const { id, ...config } = provider;
    const providerId = id.trim();
    if (!providerId) {
      throw new Error("Authentication provider ID must not be empty.");
    }
    if (providerIds.has(providerId)) {
      throw new Error(
        `Authentication provider ID "${providerId}" is configured more than once.`,
      );
    }
    providerIds.add(providerId);

    if (BUILT_IN_PROVIDER_IDS.has(providerId)) {
      socialProviders[providerId] = config;
    } else {
      genericOAuthProviders.push({
        ...config,
        providerId,
      } as GenericOAuthProviderConfig);
    }
  }

  return {
    genericOAuthProviders,
    socialProviders:
      Object.keys(socialProviders).length > 0 ? socialProviders : undefined,
  };
}
