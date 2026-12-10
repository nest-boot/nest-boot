import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import type { Provider } from "@nestjs/common";

import { featureProvider } from "../common/utils/feature-provider.util.js";
import { AuthContextService } from "../core/services/auth-context.service.js";
import { SessionService } from "../core/services/session.service.js";
import { UserService } from "../core/services/user.service.js";
import { UserDeletionService } from "../core/services/user-deletion.service.js";
import { AdminSessionResolver } from "./resolvers/admin-session.resolver.js";
import { AdminUserResolver } from "./resolvers/admin-user.resolver.js";
import { SystemAccountResolver } from "./resolvers/system-account.resolver.js";
import { AdminUserService } from "./services/admin-user.service.js";
import { AdminUserCredentialService } from "./services/admin-user-credential.service.js";
import { AdminUserModerationService } from "./services/admin-user-moderation.service.js";
import { SystemAccountService } from "./services/system-account.service.js";

/** Administration is absent unless explicitly enabled. */
export const adminProviders: Provider[] = [
  featureProvider(
    SystemAccountService,
    "admin",
    [EntityManager],
    (options, em: EntityManager) => new SystemAccountService(em, options),
  ),
  featureProvider(
    AdminUserCredentialService,
    "admin",
    [EntityManager, HashService],
    (options, em: EntityManager, hashService: HashService) =>
      new AdminUserCredentialService(em, options, hashService),
  ),
  featureProvider(
    AdminUserModerationService,
    "admin",
    [EntityManager, AuthContextService],
    (options, em: EntityManager, authContextService: AuthContextService) =>
      new AdminUserModerationService(em, options, authContextService),
  ),
  featureProvider(
    AdminUserService,
    "admin",
    [
      EntityManager,
      HashService,
      UserDeletionService,
      AuthContextService,
      SessionService,
      AdminUserCredentialService,
      AdminUserModerationService,
    ],
    (
      options,
      em: EntityManager,
      hashService: HashService,
      userDeletionService: UserDeletionService,
      authContextService: AuthContextService,
      sessionService: SessionService,
      credentials: AdminUserCredentialService,
      moderation: AdminUserModerationService,
    ) =>
      new AdminUserService(
        em,
        options,
        hashService,
        userDeletionService,
        authContextService,
        sessionService,
        credentials,
        moderation,
      ),
  ),
  featureProvider(
    SystemAccountResolver,
    "admin",
    [SystemAccountService],
    (_options, accounts: SystemAccountService) =>
      new SystemAccountResolver(accounts),
  ),
  featureProvider(
    AdminUserResolver,
    "admin",
    [AdminUserService, UserService],
    (_options, adminUsers: AdminUserService, users: UserService) =>
      new AdminUserResolver(adminUsers, users),
  ),
  featureProvider(
    AdminSessionResolver,
    "admin",
    [SessionService, AdminUserService],
    (_options, sessions: SessionService, adminUsers: AdminUserService) =>
      new AdminSessionResolver(sessions, adminUsers),
  ),
];
