import type { ConfigService } from "@nest-boot/config";
import type { ApplicationConfig } from "@nestjs/core";

import type { OAuthResourceOptions } from "../../oauth-provider/interfaces/oauth-resource-options.interface.js";
import type { AuthModuleOAuthProvider } from "../interfaces/auth-module-oauth-provider.interface.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthModuleSocialProvider } from "../interfaces/auth-module-social-provider.interface.js";
import type { AuthModuleProvider } from "../types/auth-module-provider.type.js";
import type { AuthModuleSocialProviderId } from "../types/auth-module-social-provider-id.type.js";
import type { ResolvedAuthModuleOptions } from "../types/resolved-auth-module-options.type.js";
import { createGenericOAuthConfig } from "./create-generic-oauth-config.util.js";
import { createOidcConfig } from "./create-oidc-config.util.js";
import { createSocialProvidersConfig } from "./create-social-providers-config.util.js";
import { resolveApiKeyOptions } from "./resolve-api-key-options.util.js";
import { resolveEmailAndPasswordOptions } from "./resolve-email-and-password-options.util.js";
import { resolveOAuthResourcePath } from "./resolve-oauth-resource-path.util.js";
import { splitAuthProviders } from "./split-auth-providers.util.js";
import { validateAuthOptions } from "./validate-auth-options.util.js";

/**
 * Validates and resolves all `ConfigService`-backed defaults onto `AuthModuleOptions` once.
 * @param options - Explicit authentication module options, if provided.
 * @param configService - Nest Boot ConfigService instance.
 * @param featureResources - Resources added by feature modules.
 * @param applicationConfig - Nest prefix and exclusions for feature controller paths.
 * @returns Validated authentication options with defaults and OAuth providers normalized.
 * @internal
 */
export function resolveAuthModuleOptions(
  options: AuthModuleOptions | undefined,
  configService: ConfigService,
  featureResources: readonly (string | OAuthResourceOptions)[] = [],
  applicationConfig?: ApplicationConfig,
): ResolvedAuthModuleOptions {
  const rawOptions = options ?? {};

  const secret =
    rawOptions.secret ??
    configService.get("AUTH_SECRET") ??
    configService.get("APP_SECRET");
  const disableSignUp = configService.get("AUTH_DISABLE_SIGN_UP") === "true";
  const emailAndPassword = resolveEmailAndPasswordOptions(
    configService,
    disableSignUp,
    rawOptions.emailAndPassword,
  );
  const appName = rawOptions.appName ?? configService.get("APP_NAME");
  const appURL = configService.get("APP_URL");
  const baseURL = rawOptions.baseURL ?? configService.get("AUTH_URL") ?? appURL;
  const provider = rawOptions.oauthProvider;
  const resolved: AuthModuleOptions = { ...rawOptions };
  if (rawOptions.features?.oauthProvider && provider) {
    const publicURL = appURL ?? (baseURL && new URL(baseURL).origin);
    const roots =
      provider.resources ?? (publicURL ? [publicURL.replace(/\/$/, "")] : []);
    resolved.oauthProvider = {
      ...provider,
      // Nest sets its global prefix after constructing the options provider.
      get resources() {
        const features = featureResources.map((entry) =>
          typeof entry === "string" && entry.startsWith("/")
            ? new URL(
                resolveOAuthResourcePath(entry, applicationConfig),
                publicURL,
              ).href
            : entry,
        );
        return [...roots, ...features].map((entry) =>
          typeof entry === "string" ? { identifier: entry } : entry,
        );
      },
      consentPage:
        provider.consentPage ??
        (publicURL && new URL("/oauth/consent", publicURL).href),
    };
  }
  validateAuthOptions(resolved);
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
    ...resolved,
    basePath: `/${(rawOptions.basePath ?? "/api/auth").replace(/^\/+|\/+$/g, "")}`,
    ...(appName !== undefined ? { appName } : {}),
    ...(baseURL !== undefined ? { baseURL } : {}),
    ...(apiKey !== undefined ? { apiKey } : {}),
    ...(secret !== undefined ? { secret } : {}),
    ...(providers !== undefined ? { providers } : {}),
    emailAndPassword,
  };
}
