import { randomBytes } from "node:crypto";

import { EntityManager, Reference } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { ApiKeyRepository } from "../../api-key/repositories/api-key.repository.js";
import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import {
  DEFAULT_USER_ADMIN_ROLES,
  DEFAULT_USER_ROLE,
} from "../../core/constants/user.constants.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import type { AuthenticatedSession } from "../../core/interfaces/authenticated-session.interface.js";
import { SessionRepository } from "../../core/repositories/session.repository.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import { RevokedAuthenticationException } from "../../core/revoked-authentication.exception.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { assertCurrentSession } from "../../core/utils/assert-current-session.util.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import type { BanUserOptions } from "../interfaces/ban-user-options.interface.js";
import type { ImpersonationOptions } from "../interfaces/impersonation-options.interface.js";

/** Internal collaborator handling administrative user bans, session revocation, and impersonation. */
@Injectable()
export class AdminUserModerationService {
  /**
   * Creates a new AdminUserModerationService instance.
   * @param apiKeyRepository - Repository for api key records.
   * @param sessionRepository - Repository for session records.
   * @param userRepository - Repository for user records.
   * @param em - Entity manager used for persistence.
   * @param options - Authentication module configuration.
   * @param authContextService - Internal authentication context coordinator.
   */
  constructor(
    private readonly apiKeyRepository: ApiKeyRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly userRepository: UserRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly authContextService: AuthContextService,
  ) {}

  /**
   * Bans a user and immediately revokes all of their sessions within a transaction.
   * @param target - User entity or identifier to authorize.
   * @param input - Optional ban reason and duration in seconds.
   * @returns Banned user entity.
   */
  async banUser(
    target: User | string,
    input: BanUserOptions = {},
  ): Promise<User> {
    return await runAuthQuery(this.em, async (queryEm) => {
      const user = await this.resolveUser(target, queryEm);
      authorize("ban", user);
      this.assertIdentityRevocationCanCommit(user);

      const banExpiresAt =
        input.banExpiresIn === undefined
          ? null
          : new Date(Date.now() + input.banExpiresIn * 1000);
      if (
        input.banExpiresIn !== undefined &&
        (!Number.isSafeInteger(input.banExpiresIn) ||
          input.banExpiresIn <= 0 ||
          Number.isNaN(banExpiresAt?.getTime()))
      ) {
        throw new BadRequestException(
          "Ban duration must be a positive integer number of seconds",
        );
      }

      const previous = {
        banned: user.banned,
        banReason: user.banReason,
        banExpiresAt: user.banExpiresAt,
      };
      user.banned = true;
      user.banReason = input.banReason ?? null;
      user.banExpiresAt = banExpiresAt;
      const apiKey = getCurrentApiKey();

      try {
        await queryEm.transactional(
          async (tx) => {
            // Persist the final use in the same transaction before revoking identity.
            if (apiKey?.ownerType === "user" && apiKey.user?.id === user.id) {
              const now = new Date();
              await this.apiKeyRepository.withManager(tx).nativeUpdate(
                { id: apiKey.id },
                {
                  lastUsedAt: now,
                  updatedAt: now,
                },
              );
            }
            await this.sessionRepository.withManager(tx).nativeDelete({
              $or: [{ user: String(user.id) }, { impersonatedBy: user }],
            });
            await tx.persist(user).flush();
          },
          { clear: true },
        );
      } catch (error) {
        Object.assign(user, previous);
        throw error;
      }

      if (this.affectsCurrentAuthentication(user)) {
        this.authContextService.clear();
      }
      return user;
    });
  }

  /**
   * Removes a user's ban and synchronizes the active request identity when applicable.
   * @param target - User entity or identifier to authorize.
   * @returns User after clearing the ban.
   */
  async unbanUser(target: User | string): Promise<User> {
    const user = await this.resolveUser(target);
    authorize("ban", user);
    this.assertAuthorizationCanCommit(user);
    const previous = {
      banned: user.banned,
      banReason: user.banReason,
      banExpiresAt: user.banExpiresAt,
    };
    user.banned = false;
    user.banReason = null;
    user.banExpiresAt = null;
    try {
      await this.em.persist(user).flush();
    } catch (error) {
      Object.assign(user, previous);
      throw error;
    }
    if (this.isCurrentUser(user)) {
      this.authContextService.update({ user });
    }
    return user;
  }

  /**
   * Authorizes impersonation and creates a session representing the target user.
   * @param administrator - Administrator starting the impersonation session.
   * @param target - User entity or identifier to authorize.
   * @param input - Optional request metadata for the created session.
   * @returns Impersonation session and represented user.
   */
  async impersonateUser(
    administrator: User,
    target: User | string,
    input: ImpersonationOptions = {},
  ): Promise<AuthenticatedSession> {
    assertCurrentUser(administrator);
    return await runAuthQuery(this.em, async (queryEm) => {
      const user = await this.resolveUser(target, queryEm);
      authorize("impersonate", user);
      const adminRoles = new Set(
        this.options.user?.adminRoles ?? DEFAULT_USER_ADMIN_ROLES,
      );
      const defaultRole = this.options.user?.defaultRole ?? DEFAULT_USER_ROLE;
      if ((user.roles ?? [defaultRole]).some((role) => adminRoles.has(role))) {
        authorize("impersonate-admin", user);
      }
      if (
        user.banned &&
        (!user.banExpiresAt || user.banExpiresAt.getTime() > Date.now())
      ) {
        throw new ForbiddenException("Banned users cannot be impersonated");
      }
      const session = await queryEm.transactional(
        async (tx) => {
          const created = this.createSession(tx, user, {
            ...input,
            impersonatedBy: administrator,
          });
          await tx.persist(created).flush();
          return created;
        },
        { clear: true },
      );
      return { session, user };
    });
  }

  /**
   * Ends impersonation and issues a replacement session for the original administrator.
   * @param currentSession - Active impersonation session to end.
   * @param input - Optional request metadata for the restored administrator session.
   * @returns Restored administrator session and user, or null if unavailable.
   */
  async stopImpersonating(
    currentSession: Session,
    input: ImpersonationOptions = {},
  ): Promise<AuthenticatedSession | null> {
    return await runAuthQuery(this.em, async (queryEm) => {
      assertCurrentSession(currentSession);
      const impersonatedByReference = currentSession.impersonatedBy;
      if (!impersonatedByReference) {
        return null;
      }

      this.assertIdentityRevocationCanCommit(
        Reference.unwrapReference(impersonatedByReference),
      );
      const result = await queryEm.transactional(
        async (tx) => {
          const impersonatedBy = Reference.unwrapReference<User>(
            impersonatedByReference,
          );
          const administrator = await this.userRepository
            .withManager(tx)
            .findOne({ id: String(impersonatedBy.id) }, { filters: false });
          if (!administrator) {
            return null;
          }
          if (
            administrator.banned &&
            (!administrator.banExpiresAt ||
              administrator.banExpiresAt.getTime() > Date.now())
          ) {
            await tx.remove(currentSession).flush();
            return "banned-administrator" as const;
          }

          const session = this.createSession(tx, administrator, input);
          tx.remove(currentSession).persist(session);
          await tx.flush();
          return { session, user: administrator };
        },
        { clear: true },
      );
      // A missing administrator has already cascaded deletion to this session.
      if (result === null) {
        this.authContextService.clear();
      }
      // Publish the committed revocation even when restoration returns an error.
      if (result === "banned-administrator") {
        this.authContextService.clear();
        throw new RevokedAuthenticationException(
          "Banned administrators cannot restore their session",
        );
      }
      return result;
    });
  }

  private createSession(
    em: EntityManager,
    user: User,
    input: ImpersonationOptions & { impersonatedBy?: User } = {},
  ): Session {
    const expiresIn = this.options.session?.expiresIn ?? 60 * 60 * 24 * 7;
    return this.sessionRepository.withManager(em).create({
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      impersonatedBy: input.impersonatedBy ?? null,
      ipAddress: input.ipAddress ?? null,
      token: randomBytes(32).toString("base64url"),
      userAgent: input.userAgent ?? null,
      user,
    });
  }

  private async resolveUser(
    user: User | string,
    em: EntityManager = this.em,
  ): Promise<User> {
    if (typeof user !== "string") {
      return user;
    }
    const entity = await this.userRepository
      .withManager(em)
      .findOne({ id: user }, { refresh: true });
    if (!entity) {
      throw new NotFoundException("User not found");
    }
    return entity;
  }

  private isCurrentUser(user: User): boolean {
    const current = RequestContext.isActive() ? RequestContext.get(User) : null;
    return !!current && current.id === user.id;
  }

  private affectsCurrentAuthentication(user: User): boolean {
    const session = RequestContext.isActive()
      ? RequestContext.get(Session)
      : null;
    return this.isCurrentUser(user) || session?.impersonatedBy?.id === user.id;
  }

  private assertAuthorizationCanCommit(user: User): void {
    if (this.isCurrentUser(user) && this.em.isInTransaction()) {
      throw new BadRequestException(
        "Change your own authorization outside an active transaction",
      );
    }
  }

  private assertIdentityRevocationCanCommit(user: User): void {
    if (this.affectsCurrentAuthentication(user) && this.em.isInTransaction()) {
      throw new BadRequestException(
        "Revoke your own identity outside an active transaction",
      );
    }
  }
}
