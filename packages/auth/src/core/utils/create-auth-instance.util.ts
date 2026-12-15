import type { MikroORM } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";
import type { Mailer } from "@nest-boot/mailer";
import type { ApplicationConfig } from "@nestjs/core";
import {
  betterAuth,
  type BetterAuthOptions,
  type BetterAuthPlugin,
} from "better-auth";

import type { OAuthGrantService } from "../../oauth-provider/services/oauth-grant.service.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthContextService } from "../services/auth-context.service.js";
import type { UserDeletionService } from "../services/user-deletion.service.js";
import { assertAuthBaseURL } from "./assert-auth-base-url.util.js";
import { resolveAuthBasePath } from "./resolve-auth-base-path.util.js";
import { resolveBetterAuthOptions } from "./resolve-better-auth-options.util.js";

/**
 * Constructs the single BetterAuth instance used by Nest providers.
 * @param options - Resolved authentication module configuration.
 * @param orm - MikroORM instance used for persistence.
 * @param mailer - Mailer used to deliver authentication emails.
 * @param hashService - Service for hashing and verifying passwords.
 * @param userDeletionService - Service that deletes users and their related records.
 * @param authContext - Current request authentication context.
 * @param applicationConfig - Host application's prefix, configured before initialization.
 * @param grants - Workspace OAuth grant resolver.
 * @param jwtPlugin - Signing plugin for the OAuth provider.
 * @returns Configured Better Auth instance.
 * @internal
 */
export function createAuthInstance(
  options: AuthModuleOptions = {},
  orm: MikroORM,
  mailer: Mailer,
  hashService: HashService,
  userDeletionService: UserDeletionService,
  authContext: AuthContextService,
  applicationConfig?: ApplicationConfig,
  grants?: OAuthGrantService,
  jwtPlugin?: BetterAuthPlugin,
): ReturnType<typeof betterAuth> {
  // NestFactory.create() resolves providers before callers can setGlobalPrefix().
  // Reconcile early service reads with the final mount at app.init(). Afterwards
  // the mount is fixed, just like Nest's registered middleware routes.
  let instance: ReturnType<typeof betterAuth> | undefined;
  let instanceBasePath: string | undefined;
  let initializedBasePath: string | undefined;
  const getInstance = () => {
    const basePath =
      initializedBasePath ??
      resolveAuthBasePath(options.basePath, applicationConfig);
    if (!instance || instanceBasePath !== basePath) {
      const config = resolveBetterAuthOptions(
        options,
        orm,
        mailer,
        hashService,
        userDeletionService,
        authContext,
        grants,
        jwtPlugin,
      );
      if (!applicationConfig) {
        assertAuthBaseURL(config.baseURL, basePath);
      }
      instance = betterAuth<BetterAuthOptions>({ ...config, basePath });
      instanceBasePath = basePath;
    }
    return instance;
  };
  if (!applicationConfig) {
    return getInstance();
  }
  const handler: ReturnType<typeof betterAuth>["handler"] = (request) =>
    getInstance().handler(request);
  const deferred = {
    handler,
    fetch: handler,
    get api() {
      return getInstance().api;
    },
    get options() {
      return getInstance().options;
    },
    get $context() {
      return getInstance().$context;
    },
    get $ERROR_CODES() {
      return getInstance().$ERROR_CODES;
    },
    get $Infer() {
      return getInstance().$Infer;
    },
    async onModuleInit() {
      initializedBasePath ??= resolveAuthBasePath(
        options.basePath,
        applicationConfig,
      );
      const auth = getInstance();
      assertAuthBaseURL(auth.options.baseURL, initializedBasePath);
      await auth.$context;
    },
  };
  return deferred;
}
