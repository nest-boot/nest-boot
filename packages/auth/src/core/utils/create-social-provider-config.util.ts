import type { BetterAuthOptions } from "better-auth";

import { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";
import { SocialProviderId } from "../types/social-provider-id.type.js";
import { hasSocialProviderCredentialEnvConfig } from "./has-social-provider-credential-env-config.util.js";
import { isEnvTrue } from "./is-env-true.util.js";
import { resolveRequiredSocialProviderEnv } from "./resolve-required-social-provider-env.util.js";
import { resolveSocialProviderEnabled } from "./resolve-social-provider-enabled.util.js";

type SocialProvidersConfig = NonNullable<BetterAuthOptions["socialProviders"]>;

type SocialProviderConfig<T extends SocialProviderId> = NonNullable<
  SocialProvidersConfig[T]
>;

type ResolvedSocialProviderConfig<T extends SocialProviderId> = Exclude<
  SocialProviderConfig<T>,
  (...args: never[]) => unknown
>;

/**
 * Returns provider options with environment credentials, or undefined when disabled.
 * @param provider - Authentication provider identifier.
 * @param disableSignUp - Whether provider-based registration is disabled.
 * @param options - Configuration for this operation.
 * @returns Provider options with environment credentials, or undefined when disabled.
 */
export function createSocialProviderConfig<T extends SocialProviderId>(
  provider: T,
  disableSignUp: boolean,
  options?: SocialProviderConfig<T>,
): SocialProviderConfig<T> | undefined {
  const providerConfig = SOCIAL_PROVIDER_ENV_CONFIGS[provider];
  const hasCredentialEnvConfig = hasSocialProviderCredentialEnvConfig(provider);
  const shouldDisableSignUp =
    disableSignUp || isEnvTrue(providerConfig.disableSignUp);
  const hasEnabledEnv = process.env[providerConfig.enabled] !== undefined;
  const enabled = resolveSocialProviderEnabled(provider);
  const shouldUseCredentialEnv = enabled && hasCredentialEnvConfig;
  const shouldCreateProvider = !!options || enabled;

  if (!shouldCreateProvider) {
    return undefined;
  }

  if (typeof options === "function") {
    return (async () => {
      const resolvedOptions = (await options()) as SocialProviderConfig<T>;
      return createSocialProviderConfig(
        provider,
        disableSignUp,
        resolvedOptions,
      ) as ResolvedSocialProviderConfig<T>;
    }) as SocialProviderConfig<T>;
  }

  if (!shouldUseCredentialEnv) {
    if (!options) {
      resolveRequiredSocialProviderEnv(provider, "clientId");
    }

    return {
      ...options,
      ...(hasEnabledEnv ? { enabled } : {}),
      ...(shouldDisableSignUp || options?.disableSignUp === true
        ? { disableSignUp: true }
        : {}),
    } as SocialProviderConfig<T>;
  }

  return {
    ...options,
    clientId: resolveRequiredSocialProviderEnv(provider, "clientId"),
    clientSecret: resolveRequiredSocialProviderEnv(provider, "clientSecret"),
    ...(hasEnabledEnv ? { enabled } : {}),
    disableSignUp: shouldDisableSignUp || options?.disableSignUp === true,
  };
}
