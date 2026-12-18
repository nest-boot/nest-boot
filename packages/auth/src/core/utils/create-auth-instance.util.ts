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
import type { AuthContextService } from "../services/auth-context.service.js";
import type { UserDeletionService } from "../services/user-deletion.service.js";
import type { ResolvedAuthModuleOptions } from "../types/resolved-auth-module-options.type.js";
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
  options: ResolvedAuthModuleOptions,
  orm: MikroORM,
  mailer: Mailer,
  hashService: HashService,
  userDeletionService: UserDeletionService,
  authContext: AuthContextService,
  applicationConfig?: ApplicationConfig,
  grants?: OAuthGrantService,
  jwtPlugin?: BetterAuthPlugin,
): ReturnType<typeof betterAuth> {
  // OAuth feature resources may refer to controllers whose prefix is set after
  // NestFactory.create(). Resolve them at initialization, even after an early read.
  let instance: ReturnType<typeof betterAuth> | undefined;
  const getInstance = () => {
    if (!instance) {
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
      instance = betterAuth<BetterAuthOptions>(config);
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
      if (options.features?.oauthProvider?.enabled) {
        instance = undefined;
      }
      await getInstance().$context;
    },
  };
  return deferred;
}
