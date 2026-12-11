import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import type { Provider } from "@nestjs/common";

import { ApiKeyRepository } from "../api-key/repositories/api-key.repository.js";
import { SystemAccountRepository } from "../api-key/repositories/system-account.repository.js";
import { featureProvider } from "../common/utils/feature-provider.util.js";
import { AccountRepository } from "../core/repositories/account.repository.js";
import { SessionRepository } from "../core/repositories/session.repository.js";
import { UserRepository } from "../core/repositories/user.repository.js";
import { AuthContextService } from "../core/services/auth-context.service.js";
import { SessionService } from "../core/services/session.service.js";
import { UserDeletionService } from "../core/services/user-deletion.service.js";
import { AdminUserService } from "./services/admin-user.service.js";
import { AdminUserCredentialService } from "./services/admin-user-credential.service.js";
import { AdminUserModerationService } from "./services/admin-user-moderation.service.js";
import { SystemAccountService } from "./services/system-account.service.js";

/** Administration is absent unless explicitly enabled. */
export const adminProviders: Provider[] = [
  featureProvider(
    SystemAccountService,
    "admin",
    [SystemAccountRepository, EntityManager],
    (options, systemAccountRepo: SystemAccountRepository, em: EntityManager) =>
      new SystemAccountService(systemAccountRepo, em, options),
  ),
  featureProvider(
    AdminUserCredentialService,
    "admin",
    [AccountRepository, UserRepository, EntityManager, HashService],
    (
      options,
      accountRepo: AccountRepository,
      userRepo: UserRepository,
      em: EntityManager,
      hashService: HashService,
    ) =>
      new AdminUserCredentialService(
        accountRepo,
        userRepo,
        em,
        options,
        hashService,
      ),
  ),
  featureProvider(
    AdminUserModerationService,
    "admin",
    [
      ApiKeyRepository,
      SessionRepository,
      UserRepository,
      EntityManager,
      AuthContextService,
    ],
    (
      options,
      apiKeyRepo: ApiKeyRepository,
      sessionRepo: SessionRepository,
      userRepo: UserRepository,
      em: EntityManager,
      authContextService: AuthContextService,
    ) =>
      new AdminUserModerationService(
        apiKeyRepo,
        sessionRepo,
        userRepo,
        em,
        options,
        authContextService,
      ),
  ),
  featureProvider(
    AdminUserService,
    "admin",
    [
      UserRepository,
      EntityManager,
      UserDeletionService,
      AuthContextService,
      SessionService,
      AdminUserCredentialService,
      AdminUserModerationService,
    ],
    (
      options,
      userRepo: UserRepository,
      em: EntityManager,
      userDeletionService: UserDeletionService,
      authContextService: AuthContextService,
      sessionService: SessionService,
      credentials: AdminUserCredentialService,
      moderation: AdminUserModerationService,
    ) =>
      new AdminUserService(
        userRepo,
        em,
        options,
        userDeletionService,
        authContextService,
        sessionService,
        credentials,
        moderation,
      ),
  ),
];
