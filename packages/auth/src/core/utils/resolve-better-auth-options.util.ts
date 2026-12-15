import type { MikroORM } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";
import type { Mailer } from "@nest-boot/mailer";
import { RequestContext } from "@nest-boot/request-context";
import {
  type BetterAuthOptions,
  type BetterAuthPlugin,
  getBaseURL,
} from "better-auth";
import { genericOAuth } from "better-auth/plugins";

import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { oauthProviderEntityMap } from "../../oauth-provider/constants/oauth-provider-entity-map.constants.js";
import type { OAuthGrantService } from "../../oauth-provider/services/oauth-grant.service.js";
import { createOAuthAuthorizationHook } from "../../oauth-provider/utils/create-oauth-authorization-hook.util.js";
import { createOAuthProviderPlugins } from "../../oauth-provider/utils/create-oauth-provider-plugins.util.js";
import { hasOAuthProvider } from "../../oauth-provider/utils/has-oauth-provider.util.js";
import { mikroOrmAdapter } from "../adapters/utils/mikro-orm-adapter.util.js";
import {
  authEntityMap,
  workspaceEntityMap,
} from "../constants/auth-entity-map.constants.js";
import { DEFAULT_USER_ROLE } from "../constants/user.constants.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthContextService } from "../services/auth-context.service.js";
import type { UserDeletionService } from "../services/user-deletion.service.js";
import { assertAuthSecret } from "./assert-auth-secret.util.js";
import { buildEmailAndPasswordConfig } from "./build-email-and-password-config.util.js";
import { copyBetterAuthOptions } from "./copy-better-auth-options.util.js";
import { createEmailVerificationConfig } from "./create-email-verification-config.util.js";
import { createGenericOAuthConfig } from "./create-generic-oauth-config.util.js";
import { createUserConfig } from "./create-user-config.util.js";
import { resolveAuthBasePath } from "./resolve-auth-base-path.util.js";
import { splitAuthProviders } from "./split-auth-providers.util.js";
import { validateAuthOptions } from "./validate-auth-options.util.js";

/**
 * Resolves framework configuration from already-resolved module options before constructing Better Auth.
 * @param options - Resolved authentication module configuration.
 * @param orm - MikroORM instance used for persistence.
 * @param mailer - Mailer used to deliver authentication emails.
 * @param hashService - Service for hashing and verifying passwords.
 * @param userDeletionService - Service that deletes users and their related records.
 * @param authContext - Current request authentication context.
 * @param grants - Workspace OAuth grant resolver.
 * @param jwtPlugin - Signing plugin for the OAuth provider.
 * @returns Better Auth options assembled from the module configuration.
 * @internal
 */
export function resolveBetterAuthOptions(
  options: AuthModuleOptions,
  orm: MikroORM,
  mailer: Mailer,
  hashService: HashService,
  userDeletionService: UserDeletionService,
  authContext: AuthContextService,
  grants?: OAuthGrantService,
  jwtPlugin?: BetterAuthPlugin,
): BetterAuthOptions {
  validateAuthOptions(options);
  const secret = assertAuthSecret(options.secret);
  const { genericOAuthProviders, socialProviders: socialProvidersConfig } =
    splitAuthProviders(options.providers);
  const genericOAuthConfig = createGenericOAuthConfig(
    false,
    genericOAuthProviders,
  );
  const emailAndPasswordConfig = buildEmailAndPasswordConfig(
    mailer,
    hashService,
    options.emailAndPassword,
  );
  const emailVerificationConfig = createEmailVerificationConfig(
    mailer,
    options.emailVerification,
  );
  const userConfig = createUserConfig(
    mailer,
    options.user,
    async (userId, beforeDelete) => {
      await runAuthQuery(orm.em, () =>
        userDeletionService.deleteUser(userId, beforeDelete),
      );
      // Publish the committed deletion before Better Auth runs afterDelete.
      if (
        RequestContext.isActive() &&
        RequestContext.get(User)?.id === userId
      ) {
        authContext.clear();
      }
    },
  );

  const betterAuthOptions: BetterAuthOptions = {
    appName: options.appName,
    // Resolve upstream URL environment fallbacks before validating the mount.
    // Use the root path here so the actual auth path is applied only at initialization.
    baseURL: (getBaseURL(options.baseURL, "/") ?? options.baseURL)?.replace(
      /\/+$/g,
      "",
    ),
    basePath: resolveAuthBasePath(options.basePath),
    ...(options.account ? { account: options.account } : {}),
    secret,
    emailAndPassword: emailAndPasswordConfig,
    emailVerification: emailVerificationConfig,
    user: userConfig,
    ...(socialProvidersConfig
      ? { socialProviders: socialProvidersConfig }
      : {}),
    ...(hasOAuthProvider(options)
      ? {
          hooks: {
            before: createOAuthAuthorizationHook(
              options.oauthProvider.resources,
            ),
          },
          disabledPaths: [
            "/oauth2/register",
            "/oauth2/create-client",
            "/admin/oauth2/create-client",
          ],
        }
      : {}),
    plugins: [
      ...(options.features?.oauthProvider
        ? createOAuthProviderPlugins(options, grants, jwtPlugin)
        : []),
      ...(genericOAuthConfig.length > 0
        ? [
            genericOAuth({
              config: genericOAuthConfig,
            }),
          ]
        : []),
    ],
    database: mikroOrmAdapter({
      defaultUserRole: options.user?.defaultRole ?? DEFAULT_USER_ROLE,
      orm,
      entities:
        options.features?.workspace === true
          ? {
              ...authEntityMap,
              ...workspaceEntityMap,
              ...(options.features?.oauthProvider
                ? oauthProviderEntityMap
                : {}),
            }
          : authEntityMap,
    }),
  };

  copyBetterAuthOptions(betterAuthOptions, options);
  return betterAuthOptions;
}
