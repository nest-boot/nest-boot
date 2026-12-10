import type { ConfigService } from "@nest-boot/config";

import type { AuthFeaturesOptions } from "../interfaces/auth-features-options.interface.js";
import type { AuthModuleOAuthProvider } from "../interfaces/auth-module-oauth-provider.interface.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthModuleSocialProvider } from "../interfaces/auth-module-social-provider.interface.js";
import type { AuthModuleProvider } from "../types/auth-module-provider.type.js";
import type { AuthModuleSocialProviderId } from "../types/auth-module-social-provider-id.type.js";
import { createGenericOAuthConfig } from "./create-generic-oauth-config.util.js";
import { createOidcConfig } from "./create-oidc-config.util.js";
import { createSocialProvidersConfig } from "./create-social-providers-config.util.js";
import { isEnvTrue } from "./is-env-true.util.js";
import { resolveApiKeyOptions } from "./resolve-api-key-options.util.js";
import { resolveEmailAndPasswordOptions } from "./resolve-email-and-password-options.util.js";
import { splitAuthProviders } from "./split-auth-providers.util.js";
import { validateAuthOptions } from "./validate-auth-options.util.js";

/**
 * Validates and resolves all `ConfigService`-backed defaults onto `AuthModuleOptions` once.
 * @param options - Explicit authentication module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @param features - Synchronous feature flags registered on `AuthModule.forRoot` / `forRootAsync`.
 * @returns Validated authentication options with defaults and OAuth providers normalized.
 * @internal
 */
export function resolveAuthModuleOptions(
  options: AuthModuleOptions | undefined,
  configService: ConfigService,
  features?: AuthFeaturesOptions,
): AuthModuleOptions {
  const rawOptions: AuthModuleOptions = {
    ...(options ?? {}),
    ...(features !== undefined ? { features } : {}),
  };
  validateAuthOptions(rawOptions);

  const secret =
    rawOptions.secret ??
    configService.get<string>("AUTH_SECRET") ??
    configService.get<string>("APP_SECRET");
  const disableSignUp = isEnvTrue(configService, "AUTH_DISABLE_SIGN_UP");
  const emailAndPassword = resolveEmailAndPasswordOptions(
    configService,
    disableSignUp,
    rawOptions.emailAndPassword,
  );
  const appName = rawOptions.appName ?? configService.get<string>("APP_NAME");
  const baseURL =
    rawOptions.baseURL ??
    configService.get<string>("AUTH_URL") ??
    configService.get<string>("APP_URL");
  const apiKey = resolveApiKeyOptions(rawOptions.apiKey);

  const split = splitAuthProviders(rawOptions.providers);
  const oidcConfig = createOidcConfig(configService, disableSignUp);
  const genericOAuthProviders = createGenericOAuthConfig(
    disableSignUp,
    split.genericOAuthProviders,
    oidcConfig,
  );
  const socialProviders = createSocialProvidersConfig(
    configService,
    disableSignUp,
    split.socialProviders,
  );

  const normalizedProviders: AuthModuleProvider[] = [];
  for (const [id, config] of Object.entries(socialProviders ?? {})) {
    if (config !== undefined) {
      normalizedProviders.push({
        ...(config as Omit<AuthModuleSocialProvider, "id">),
        id: id as AuthModuleSocialProviderId,
      });
    }
  }
  for (const { providerId, ...config } of genericOAuthProviders) {
    normalizedProviders.push({
      ...(config as Omit<AuthModuleOAuthProvider, "id">),
      id: providerId,
    });
  }

  const providers =
    rawOptions.providers !== undefined || normalizedProviders.length > 0
      ? normalizedProviders
      : undefined;

  return {
    ...rawOptions,
    ...(appName !== undefined ? { appName } : {}),
    ...(baseURL !== undefined ? { baseURL } : {}),
    ...(apiKey !== undefined ? { apiKey } : {}),
    ...(secret !== undefined ? { secret } : {}),
    ...(providers !== undefined ? { providers } : {}),
    emailAndPassword,
  };
}
