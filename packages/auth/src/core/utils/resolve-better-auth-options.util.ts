import type { MikroORM } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";
import type { Mailer } from "@nest-boot/mailer";
import { RequestContext } from "@nest-boot/request-context";
import { type BetterAuthOptions, getBaseURL } from "better-auth";
import { genericOAuth } from "better-auth/plugins";

import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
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
import { copyBetterAuthOptions } from "./copy-better-auth-options.util.js";
import { createEmailAndPasswordConfig } from "./create-email-and-password-config.util.js";
import { createEmailVerificationConfig } from "./create-email-verification-config.util.js";
import { createGenericOAuthConfig } from "./create-generic-oauth-config.util.js";
import { createOidcConfig } from "./create-oidc-config.util.js";
import { createSocialProvidersConfig } from "./create-social-providers-config.util.js";
import { createUserConfig } from "./create-user-config.util.js";
import { isEnvTrue } from "./is-env-true.util.js";
import { resolveAuthBasePath } from "./resolve-auth-base-path.util.js";
import { resolveSecret } from "./resolve-secret.util.js";
import { splitAuthProviders } from "./split-auth-providers.util.js";
import { validateAuthOptions } from "./validate-auth-options.util.js";

/**
 * Resolves framework configuration before constructing the upstream instance.
 * @param options - Authentication module configuration.
 * @param orm - MikroORM instance used for persistence.
 * @param mailer - Mailer used to deliver authentication emails.
 * @param hashService - Service for hashing and verifying passwords.
 * @param userDeletionService - Service that deletes users and their related records.
 * @param authContext - Current request authentication context.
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
): BetterAuthOptions {
  validateAuthOptions(options);
  const secret = resolveSecret(options);
  const disableSignUp = isEnvTrue("AUTH_DISABLE_SIGN_UP");
  const providers = splitAuthProviders(options.providers);
  const oidcConfig = createOidcConfig(disableSignUp);
  const genericOAuthConfig = createGenericOAuthConfig(
    disableSignUp,
    providers.genericOAuthProviders,
    oidcConfig,
  );
  const emailAndPasswordConfig = createEmailAndPasswordConfig(
    disableSignUp,
    mailer,
    hashService,
    options.emailAndPassword,
  );
  const emailVerificationConfig = createEmailVerificationConfig(
    mailer,
    options.emailVerification,
  );
  const socialProvidersConfig = createSocialProvidersConfig(
    disableSignUp,
    providers.socialProviders,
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

  const baseURL =
    options.baseURL ?? process.env.AUTH_URL ?? process.env.APP_URL;
  const betterAuthOptions: BetterAuthOptions = {
    appName: options.appName ?? process.env.APP_NAME,
    // Resolve upstream URL environment fallbacks before validating the mount.
    // Use the root path here so the actual auth path is applied only at initialization.
    baseURL: (getBaseURL(baseURL, "/") ?? baseURL)?.replace(/\/+$/g, ""),
    basePath: resolveAuthBasePath(options.basePath),
    ...(options.account ? { account: options.account } : {}),
    secret,
    emailAndPassword: emailAndPasswordConfig,
    emailVerification: emailVerificationConfig,
    ...(userConfig ? { user: userConfig } : {}),
    ...(socialProvidersConfig
      ? { socialProviders: socialProvidersConfig }
      : {}),
    plugins: [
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
        options.workspace?.enabled === true
          ? { ...authEntityMap, ...workspaceEntityMap }
          : authEntityMap,
    }),
  };

  copyBetterAuthOptions(betterAuthOptions, options);
  return betterAuthOptions;
}
