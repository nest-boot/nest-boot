import { EntityManager } from "@mikro-orm/core";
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
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { AuthenticatedSession } from "../interfaces/authenticated-session.interface.js";
import type { UserHasPermissionsOptions } from "../interfaces/user-has-permissions-options.interface.js";
import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";
import { assertCurrentUser } from "../utils/assert-current-user.util.js";
import { banAuthUser } from "../utils/ban-auth-user.util.js";
import { createCredentialAuthUser } from "../utils/create-credential-auth-user.util.js";
import { impersonateAuthUser } from "../utils/impersonate-auth-user.util.js";
import { listAuthPermissions } from "../utils/list-auth-permissions.util.js";
import { normalizeAuthPermissions } from "../utils/normalize-auth-permissions.util.js";
import { normalizeAuthRoles } from "../utils/normalize-auth-roles.util.js";
import { setCredentialAuthUserPassword } from "../utils/set-credential-auth-user-password.util.js";
import { stopImpersonatingAuthUser } from "../utils/stop-impersonating-auth-user.util.js";
import { AuthContextService } from "./auth-context.service.js";
import { UserDeletionService } from "./user-deletion.service.js";

const MUTABLE_USER_FIELDS = new Set([
  "email",
  "emailVerified",
  "image",
  "name",
]);

/**
 * Validates and normalizes mutable profile fields for a user update.
 * @param input - Requested field values for the user update.
 * @returns Normalized fields ready to assign onto the user entity.
 */
function createUserUpdateData(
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
    return await createCredentialAuthUser(
      this.em,
      this.options,
      this.hashService,
      input,
    );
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
    const data = createUserUpdateData(input);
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
      await banAuthUser(em, user, input);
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
      return await impersonateAuthUser(
        em,
        this.options,
        administrator,
        user,
        input,
      );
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
    return await runAuthQuery(
      this.em,
      async (em) =>
        await stopImpersonatingAuthUser(
          em,
          this.options,
          currentSession,
          input,
          (user) => {
            this.assertIdentityRevocationCanCommit(user);
          },
          () => {
            this.authContextService.clear();
          },
        ),
    );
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
      await setCredentialAuthUserPassword(
        em,
        this.options,
        this.hashService,
        user,
        newPassword,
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

  private get roles(): AuthModuleRoles {
    return resolveAuthCatalog(this.options, "user").roles;
  }

  private get defaultRole(): string {
    return this.options.user?.defaultRole ?? DEFAULT_USER_ROLE;
  }

  private get permissions(): readonly string[] {
    return resolveAuthCatalog(this.options, "user").permissions;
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
