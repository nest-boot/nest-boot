import { randomBytes } from "node:crypto";

import { EntityManager, Reference } from "@mikro-orm/core";
import type { EntityManager as SqlEntityManager } from "@mikro-orm/sql";
import {
  type ConnectionArgsInterface,
  ConnectionManager,
  type ConnectionResult,
  type Count,
  type CountArgsInterface,
} from "@nest-boot/graphql-connection";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type { UserPermissionOption } from "../../admin/dtos/user-permission-option.object.js";
import type { UserRoleOption } from "../../admin/dtos/user-role-option.object.js";
import type { BanUserOptions } from "../../admin/interfaces/ban-user-options.interface.js";
import type { CreateUserOptions } from "../../admin/interfaces/create-user-options.interface.js";
import type { ImpersonationOptions } from "../../admin/interfaces/impersonation-options.interface.js";
import type { UpdateUserOptions } from "../../admin/interfaces/update-user-options.interface.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { getCountAuthorization } from "../../common/utils/get-count-authorization.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRolePermissions } from "../../common/utils/resolve-role-permissions.util.js";
import { resolveUserPermissions } from "../../common/utils/resolve-user-permissions.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import {
  DEFAULT_MAX_PASSWORD_LENGTH,
  DEFAULT_MIN_PASSWORD_LENGTH,
  DEFAULT_USER_ADMIN_ROLES,
  DEFAULT_USER_ROLE,
} from "../constants/user.constants.js";
import type { PasswordPolicy } from "../dtos/password-policy.object.js";
import { UserConnection } from "../dtos/user.connection.js";
import { Account } from "../entities/account.entity.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthenticatedSession } from "../interfaces/authenticated-session.interface.js";
import type { UserHasPermissionsOptions } from "../interfaces/user-has-permissions-options.interface.js";
import { RevokedAuthenticationException } from "../revoked-authentication.exception.js";
import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";
import { assertCurrentSession } from "../utils/assert-current-session.util.js";
import { assertCurrentUser } from "../utils/assert-current-user.util.js";
import { listAuthPermissions } from "../utils/list-auth-permissions.util.js";
import { normalizeAuthPermissions } from "../utils/normalize-auth-permissions.util.js";
import { normalizeAuthRoles } from "../utils/normalize-auth-roles.util.js";
import { AuthContextService } from "./auth-context.service.js";
import { UserDeletionService } from "./user-deletion.service.js";

const CREDENTIAL_ISSUER = "local:credential";
const CREDENTIAL_PROVIDER_ID = "credential";
const MUTABLE_USER_FIELDS = new Set([
  "email",
  "emailVerified",
  "image",
  "name",
]);

/** User management implemented with the built-in MikroORM entities. */
@Injectable()
export class UserService {
  /**
   * Creates a new UserService instance.
   * @param em - Entity manager used for persistence.
   * @param options - Authentication module configuration.
   * @param hashService - Service for hashing and verifying passwords.
   * @param userDeletionService - Service that deletes users and their related records.
   * @param userDeletionService.deleteUser - Callback that deletes the user and related records.
   * @param authContextService - Internal authentication context coordinator.
   */
  constructor(
    /** MikroORM entity manager used for authentication persistence. */
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly hashService: HashService,
    @Inject(UserDeletionService)
    private readonly userDeletionService: {
      deleteUser(
        userId: string,
        beforeDelete?: () => Promise<void>,
      ): Promise<User | null>;
    },
    private readonly authContextService: AuthContextService,
  ) {}

  /**
   * Returns the configured credential password length limits.
   * @returns Configured minimum and maximum password lengths.
   */
  getPasswordPolicy(): PasswordPolicy {
    return {
      minLength:
        this.options.emailAndPassword?.minPasswordLength ??
        DEFAULT_MIN_PASSWORD_LENGTH,
      maxLength:
        this.options.emailAndPassword?.maxPasswordLength ??
        DEFAULT_MAX_PASSWORD_LENGTH,
    };
  }

  /**
   * Creates a user and its credential account atomically.
   * @param input - Requested field values for the operation.
   * @returns Persisted user.
   */
  @PreAuthorize("create", User)
  @PreAuthorize(
    ({ ability }, input: CreateUserOptions) =>
      (input.roles === undefined || ability.can("set-roles", User)) &&
      (input.permissions === undefined || ability.can("set-permissions", User)),
  )
  async createUser(input: CreateUserOptions): Promise<User> {
    return await runAuthQuery(this.em, async (em) => {
      this.assertPasswordLength(input.password);
      const permissions = this.normalizePermissions(input.permissions ?? []);
      const roles = this.normalizeRoles(input.roles ?? [this.defaultRole]);
      assertCanGrantPermissions(this.options, "user", [
        ...resolveRolePermissions(this.options, "user", roles),
        ...permissions,
      ]);
      const email = input.email.trim().toLowerCase();

      const password = await this.hashPassword(input.password);

      return await em.transactional(
        async (em) => {
          const user = em.create(User, {
            email,
            emailVerified: false,
            name: input.name,
            permissions,
            roles,
          });
          authorize("create", user);
          if (input.roles !== undefined) {
            authorize("set-roles", user);
          }
          if (input.permissions !== undefined) {
            authorize("set-permissions", user);
          }
          em.persist(user);
          await em.flush();

          const userId = String(user.id);
          const account = em.create(Account, {
            accountId: userId,
            issuer: CREDENTIAL_ISSUER,
            password,
            providerId: CREDENTIAL_PROVIDER_ID,
            user,
          });
          em.persist(account);
          await em.flush();
          return user;
        },
        { clear: true },
      );
    });
  }

  /**
   * Gets a user by identifier within the request's RLS scope.
   * @param userId - Identifier of the user that owns the resource.
   * @returns Matching user, or null if no user has that identifier.
   */
  @PreAuthorize("read", User)
  @PostAuthorize("read")
  async getUser(userId: string): Promise<User | null> {
    return await this.em.findOne(User, {
      id: userId,
    });
  }

  /**
   * Gets a user by normalized email within the request's RLS scope.
   * @param email - Email address used to identify the user.
   * @returns Matching user, or null if no user has that email.
   */
  @PreAuthorize("read", User)
  @PostAuthorize("read")
  async getUserByEmail(email: string): Promise<User | null> {
    return await this.em.findOne(User, {
      email: email.trim().toLowerCase(),
    });
  }

  /**
   * Updates mutable user fields.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @returns User after the requested profile changes.
   */
  @PreAuthorize("update", User)
  async updateUser(
    user: User | string,
    input: UpdateUserOptions,
  ): Promise<User> {
    user = await this.resolveUser(user);
    authorize("update", user);
    const data = this.createUserUpdateData(input);
    if (input.email !== undefined || input.emailVerified !== undefined) {
      authorize("set-email", user);
    }
    this.assertAuthorizationCanCommit(user);
    const previous = {
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      name: user.name,
    };
    try {
      this.em.assign(user, data);
      await this.em.persist(user).flush();
    } catch (error) {
      Object.assign(user, previous);
      throw error;
    }
    this.syncCurrentUser(user);
    return user;
  }

  /**
   * Replaces a user's application permissions.
   * @param user - The user whose account is being accessed.
   * @param permissions - Permission names to apply.
   * @returns User after replacing direct permissions.
   */
  @PreAuthorize("set-permissions", User)
  async setUserPermissions(
    user: User | string,
    permissions: string[],
  ): Promise<User> {
    user = await this.resolveUser(user);
    authorize("set-permissions", user);
    const normalized = this.normalizePermissions(permissions);
    assertCanGrantPermissions(this.options, "user", normalized);
    this.assertAuthorizationCanCommit(user);
    const previous = user.permissions;
    user.permissions = normalized;
    try {
      await this.em.persist(user).flush();
    } catch (error) {
      user.permissions = previous;
      throw error;
    }
    this.syncCurrentUser(user);
    return user;
  }

  /**
   * Replaces the roles assigned to a user.
   * @param user - The user whose account is being accessed.
   * @param roleNames - Role names to validate.
   * @returns User after replacing assigned roles.
   */
  @PreAuthorize("set-roles", User)
  async setUserRoles(
    user: User | string,
    roleNames: string | readonly string[],
  ): Promise<User> {
    user = await this.resolveUser(user);
    authorize("set-roles", user);
    const roles = this.normalizeRoles(roleNames);
    assertCanGrantPermissions(
      this.options,
      "user",
      resolveRolePermissions(this.options, "user", roles),
    );
    this.assertAuthorizationCanCommit(user);
    const previous = user.roles;
    user.roles = roles;
    try {
      await this.em.persist(user).flush();
    } catch (error) {
      user.roles = previous;
      throw error;
    }
    this.syncCurrentUser(user);
    return user;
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

  private async resolveUser(
    user: User | string,
    em: EntityManager = this.em,
  ): Promise<User> {
    if (typeof user !== "string") {
      return user;
    }
    const entity = await em.findOne(User, { id: user }, { refresh: true });
    if (!entity) {
      throw new NotFoundException("User not found");
    }
    return entity;
  }

  /**
   * Lists all configured roles with the current principal's grant availability.
   * @returns Role choices and whether each is within the caller's grant ceiling.
   */
  @PreAuthorize("set-roles", User)
  listRoles(): UserRoleOption[] {
    return Object.keys(this.roles).map((role) => ({
      role,
      grantable: canGrantPermissions(
        this.options,
        "user",
        resolveRolePermissions(this.options, "user", [role]),
      ),
    }));
  }

  /**
   * Lists all configured permissions with the current principal's grant availability.
   * @returns Permission choices and whether each is within the caller's grant ceiling.
   */
  @PreAuthorize("set-permissions", User)
  listPermissions(): UserPermissionOption[] {
    return listAuthPermissions(this.permissions).map((permission) => ({
      permission,
      grantable: canGrantPermissions(this.options, "user", [permission]),
    }));
  }

  /**
   * Resolves permissions inherited from roles plus direct user permissions.
   * @param user - The user whose account is being accessed.
   * @returns Union of the user's role permissions and direct permissions.
   */
  getEffectiveUserPermissions(user: User): string[] {
    return resolveUserPermissions(this.options, user);
  }

  /**
   * Paginates users without bypassing application RLS.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated users matching the supplied query.
   */
  @PreAuthorize("read", User)
  async getUserConnection(
    args: ConnectionArgsInterface<User>,
  ): Promise<ConnectionResult<User>> {
    const manager = new ConnectionManager(this.em as SqlEntityManager);
    const connection = await manager.find<User>(UserConnection, args);
    for (const { node } of connection.edges) {
      authorize("read", node);
    }
    return connection;
  }

  /**
   * Counts users visible to the current principal.
   * @param args - The search and filter arguments.
   * @returns The bounded count of matching users.
   */
  async getUserCount(args: CountArgsInterface<User>): Promise<Count> {
    const assertMatch = getCountAuthorization("read", User);
    return await new ConnectionManager(this.em as SqlEntityManager).count(
      UserConnection,
      args,
      { assertMatch },
    );
  }

  /**
   * Bans a user and immediately revokes all of their sessions.
   * @param target - User entity or identifier to authorize.
   * @param input - Requested field values for the operation.
   * @returns Banned user.
   */
  @PreAuthorize("ban", User)
  async banUser(
    target: User | string,
    input: BanUserOptions = {},
  ): Promise<User> {
    return await runAuthQuery(this.em, async (em) => {
      const user = await this.resolveUser(target, em);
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
        await em.transactional(
          async (em) => {
            // Persist the final use in the same transaction before revoking identity.
            if (apiKey?.ownerType === "user" && apiKey.user?.id === user.id) {
              const now = new Date();
              await em.nativeUpdate(
                ApiKey,
                { id: apiKey.id },
                {
                  lastUsedAt: now,
                  updatedAt: now,
                },
              );
            }
            await em.nativeDelete(Session, {
              $or: [{ user: String(user.id) }, { impersonatedBy: user }],
            });
            await em.persist(user).flush();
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
   * Removes a user's ban.
   * @param user - The user whose account is being accessed.
   * @returns User after clearing the ban.
   */
  @PreAuthorize("ban", User)
  async unbanUser(user: User | string): Promise<User> {
    user = await this.resolveUser(user);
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
    this.syncCurrentUser(user);
    return user;
  }

  /**
   * Creates a session that impersonates another user.
   * @param administrator - Administrator starting the impersonation session.
   * @param target - User entity or identifier to authorize.
   * @param input - Requested field values for the operation.
   * @returns Impersonation session and the user it represents.
   */
  @PreAuthorize("impersonate", User)
  async impersonateUser(
    administrator: User,
    target: User | string,
    input: ImpersonationOptions = {},
  ): Promise<AuthenticatedSession> {
    assertCurrentUser(administrator);
    return await runAuthQuery(this.em, async (em) => {
      const user = await this.resolveUser(target, em);
      authorize("impersonate", user);
      if (this.isAdmin(user)) {
        authorize("impersonate-admin", user);
      }
      if (this.isActivelyBanned(user)) {
        throw new ForbiddenException("Banned users cannot be impersonated");
      }
      const session = await em.transactional(
        async (em) => {
          const session = this.createSession(em, user, {
            ...input,
            impersonatedBy: administrator,
          });
          await em.persist(session).flush();
          return session;
        },
        { clear: true },
      );
      return { session, user };
    });
  }

  /**
   * Ends impersonation and creates a replacement administrator session.
   * @param currentSession - Session represented by the current request.
   * @param input - Requested field values for the operation.
   * @returns Restored administrator session and user, or null.
   */
  async stopImpersonating(
    currentSession: Session,
    input: ImpersonationOptions = {},
  ): Promise<AuthenticatedSession | null> {
    return await runAuthQuery(this.em, async (em) => {
      assertCurrentSession(currentSession);
      const impersonatedByReference = currentSession.impersonatedBy;
      if (!impersonatedByReference) {
        return null;
      }

      this.assertIdentityRevocationCanCommit(
        Reference.unwrapReference(impersonatedByReference),
      );
      const result = await em.transactional(
        async (em) => {
          const impersonatedBy = Reference.unwrapReference<User>(
            impersonatedByReference,
          );
          const administrator = await em.findOne(
            User,
            { id: String(impersonatedBy.id) },
            { filters: false },
          );
          if (!administrator) {
            return null;
          }
          if (this.isActivelyBanned(administrator)) {
            await em.remove(currentSession).flush();
            return "banned-administrator" as const;
          }

          const session = this.createSession(em, administrator, input);
          em.remove(currentSession).persist(session);
          await em.flush();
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

  /**
   * Permanently deletes a user and all dependent authentication records.
   * @param user - The user whose account is being accessed.
   * @returns Metadata of the deleted user.
   */
  @PreAuthorize("delete", User)
  async deleteUser(user: User | string): Promise<User> {
    user = await this.resolveUser(user);
    authorize("delete", user);
    this.assertIdentityRevocationCanCommit(user);
    const deleted = await this.userDeletionService.deleteUser(String(user.id));
    if (deleted === null) {
      throw new NotFoundException("User not found");
    }
    if (this.affectsCurrentAuthentication(user)) {
      this.authContextService.clear();
    }
    return user;
  }

  /**
   * Sets or replaces a user's credential password.
   * @param target - User entity or identifier to authorize.
   * @param newPassword - New plaintext password to validate and store.
   */
  @PreAuthorize("set-password", User)
  async setUserPassword(
    target: User | string,
    newPassword: string,
  ): Promise<void> {
    await runAuthQuery(this.em, async (em) => {
      const user = await this.resolveUser(target, em);
      authorize("set-password", user);
      this.assertPasswordLength(newPassword);
      const password = await this.hashPassword(newPassword);
      await em.transactional(
        async (em) => {
          const account = await em.findOne(
            Account,
            {
              issuer: CREDENTIAL_ISSUER,
              accountId: String(user.id),
              providerId: CREDENTIAL_PROVIDER_ID,
              user: String(user.id),
            },
            { filters: false },
          );

          if (account) {
            account.password = password;
          } else {
            em.persist(
              em.create(Account, {
                accountId: String(user.id),
                issuer: CREDENTIAL_ISSUER,
                password,
                providerId: CREDENTIAL_PROVIDER_ID,
                user,
              }),
            );
          }
          await em.flush();
        },
        { clear: true },
      );
    });
  }

  /**
   * Checks flattened `subject:action` values against a user's permissions.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @returns Whether every requested permission is effective for the principal.
   */
  hasPermissions(user: User, input: UserHasPermissionsOptions): boolean {
    const permissions = new Set(this.getEffectiveUserPermissions(user));
    return Object.entries(input.permissions).every(([subject, actions]) =>
      actions.every((action) => permissions.has(`${subject}:${action}`)),
    );
  }

  /**
   * Returns whether any assigned role is classified as administrative.
   * @param user - The user whose account is being accessed.
   * @returns Whether the user has a configured administrator role.
   */
  isAdmin(user: User): boolean {
    const adminRoles = new Set(
      this.options.user?.adminRoles ?? DEFAULT_USER_ADMIN_ROLES,
    );
    return (user.roles ?? [this.defaultRole]).some((role) =>
      adminRoles.has(role),
    );
  }

  private normalizeRoles(role: string | readonly string[]): string[] {
    return normalizeAuthRoles(role, this.roles);
  }

  private normalizePermissions(permissions: readonly string[]): string[] {
    return normalizeAuthPermissions(permissions, this.permissions, "User");
  }

  private createUserUpdateData(
    input: UpdateUserOptions,
  ): Record<string, unknown> {
    const unsupportedFields = Object.keys(input).filter(
      (field) => !MUTABLE_USER_FIELDS.has(field),
    );
    if (unsupportedFields.length > 0) {
      throw new BadRequestException(
        `User update contains unsupported fields: ${unsupportedFields.join(", ")}`,
      );
    }

    return {
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
      ...(input.email === undefined
        ? {}
        : { email: input.email.trim().toLowerCase() }),
    };
  }

  private get roles(): AuthModuleRoles {
    return resolveAuthCatalog(this.options, "user").roles;
  }

  private get defaultRole(): string {
    return this.options.user?.defaultRole ?? DEFAULT_USER_ROLE;
  }

  private get permissions(): readonly string[] {
    return resolveAuthCatalog(this.options, "user").permissions;
  }

  private createSession(
    em: EntityManager,
    user: User,
    input: ImpersonationOptions & { impersonatedBy?: User },
  ): Session {
    const expiresIn = this.options.session?.expiresIn ?? 60 * 60 * 24 * 7;
    return em.create(Session, {
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      impersonatedBy: input.impersonatedBy ?? null,
      ipAddress: input.ipAddress ?? null,
      token: randomBytes(32).toString("base64url"),
      userAgent: input.userAgent ?? null,
      user,
    });
  }

  private async hashPassword(password: string): Promise<string> {
    return await (
      this.options.emailAndPassword?.password?.hash ??
      ((value: string) => this.hashService.hash(value))
    )(password);
  }

  private assertPasswordLength(password: string): void {
    const { minLength: minimum, maxLength: maximum } = this.getPasswordPolicy();

    if (password.length < minimum) {
      throw new BadRequestException(
        `Password must contain at least ${String(minimum)} characters`,
      );
    }
    if (password.length > maximum) {
      throw new BadRequestException(
        `Password must contain at most ${String(maximum)} characters`,
      );
    }
  }

  private isActivelyBanned(user: User): boolean {
    return (
      user.banned &&
      (!user.banExpiresAt || user.banExpiresAt.getTime() > Date.now())
    );
  }

  private syncCurrentUser(user: User): void {
    if (!this.isCurrentUser(user)) {
      return;
    }
    this.authContextService.update({ user });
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
