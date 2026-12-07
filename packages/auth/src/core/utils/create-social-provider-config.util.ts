import type { ConfigService } from "@nest-boot/config";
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
 * Returns provider options with configured credentials, or undefined when disabled.
 * @template T - Social provider identifier literal.
 * @param configService - Nest Boot ConfigService instance.
 * @param provider - Authentication provider identifier.
 * @param disableSignUp - Whether provider-based registration is disabled.
 * @param options - Configuration for this operation.
 * @returns Provider options with configured credentials, or undefined when disabled.
 */
export function createSocialProviderConfig<T extends SocialProviderId>(
  configService: ConfigService,
  provider: T,
  disableSignUp: boolean,
  options?: SocialProviderConfig<T>,
): SocialProviderConfig<T> | undefined {
  const providerConfig = SOCIAL_PROVIDER_ENV_CONFIGS[provider];
  const hasCredentialEnvConfig = hasSocialProviderCredentialEnvConfig(
    configService,
    provider,
  );
  const shouldDisableSignUp =
    disableSignUp || isEnvTrue(configService, providerConfig.disableSignUp);
  const hasEnabledEnv =
    configService.get<string | boolean>(providerConfig.enabled) !== undefined;
  const enabled = resolveSocialProviderEnabled(configService, provider);
  const shouldUseCredentialEnv = enabled && hasCredentialEnvConfig;
  const shouldCreateProvider = !!options || enabled;

  if (!shouldCreateProvider) {
    return undefined;
  }

  if (typeof options === "function") {
    return (async () => {
      const resolvedOptions = (await options()) as SocialProviderConfig<T>;
      return createSocialProviderConfig(
        configService,
        provider,
        disableSignUp,
        resolvedOptions,
      ) as ResolvedSocialProviderConfig<T>;
    }) as SocialProviderConfig<T>;
  }

  if (!shouldUseCredentialEnv) {
    if (!options) {
      resolveRequiredSocialProviderEnv(configService, provider, "clientId");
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
    clientId: resolveRequiredSocialProviderEnv(
      configService,
      provider,
      "clientId",
    ),
    clientSecret: resolveRequiredSocialProviderEnv(
      configService,
      provider,
      "clientSecret",
    ),
    ...(hasEnabledEnv ? { enabled } : {}),
    disableSignUp: shouldDisableSignUp || options?.disableSignUp === true,
  };
}
