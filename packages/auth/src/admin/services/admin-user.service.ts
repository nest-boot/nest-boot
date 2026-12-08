import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRolePermissions } from "../../common/utils/resolve-role-permissions.util.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import type { AuthenticatedSession } from "../../core/interfaces/authenticated-session.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { SessionService } from "../../core/services/session.service.js";
import { UserDeletionService } from "../../core/services/user-deletion.service.js";
import type { AuthModuleRoles } from "../../core/types/auth-module-roles.type.js";
import { listAuthPermissions } from "../../core/utils/list-auth-permissions.util.js";
import { normalizeAuthPermissions } from "../../core/utils/normalize-auth-permissions.util.js";
import { normalizeAuthRoles } from "../../core/utils/normalize-auth-roles.util.js";
import type { UserPermissionOption } from "../dtos/user-permission-option.object.js";
import type { UserRoleOption } from "../dtos/user-role-option.object.js";
import type { BanUserOptions } from "../interfaces/ban-user-options.interface.js";
import type { CreateUserOptions } from "../interfaces/create-user-options.interface.js";
import type { ImpersonationOptions } from "../interfaces/impersonation-options.interface.js";
import type { UpdateUserOptions } from "../interfaces/update-user-options.interface.js";
import { AdminUserCredentialService } from "./admin-user-credential.service.js";
import { AdminUserModerationService } from "./admin-user-moderation.service.js";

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

/** Administrative user lifecycle, authorization grant, moderation, and impersonation operations. */
@Injectable()
export class AdminUserService {
  /**
   * Creates a new AdminUserService instance.
   * @param em - Entity manager used for persistence.
   * @param options - Authentication module configuration.
   * @param hashService - Service for hashing credential passwords.
   * @param userDeletionService - Service that deletes users and their related records.
   * @param userDeletionService.deleteUser - Callback that deletes the user and related records.
   * @param authContextService - Internal authentication context coordinator.
   * @param sessionService - Optional session cookie manager for request impersonation adoption.
   * @param adminUserCredentialService - Internal collaborator for credential accounts and passwords.
   * @param adminUserModerationService - Internal collaborator for bans and impersonation sessions.
   */
  constructor(
    /** MikroORM entity manager used for authentication persistence. */
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    hashService: HashService,
    @Inject(UserDeletionService)
    private readonly userDeletionService: {
      deleteUser(
        userId: string,
        beforeDelete?: () => Promise<void>,
      ): Promise<User | null>;
    },
    private readonly authContextService: AuthContextService,
    @Optional()
    private readonly sessionService?: SessionService,
    @Optional()
    private readonly adminUserCredentialService: AdminUserCredentialService = new AdminUserCredentialService(
      em,
      options,
      hashService,
    ),
    @Optional()
    private readonly adminUserModerationService: AdminUserModerationService = new AdminUserModerationService(
      em,
      options,
      authContextService,
    ),
  ) {}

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
    return await this.adminUserCredentialService.createUser(input);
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
    return await this.adminUserModerationService.banUser(target, input);
  }

  /**
   * Removes a user's ban.
   * @param user - The user whose account is being accessed.
   * @returns User after clearing the ban.
   */
  @PreAuthorize("ban", User)
  async unbanUser(user: User | string): Promise<User> {
    return await this.adminUserModerationService.unbanUser(user);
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
    return await this.adminUserModerationService.impersonateUser(
      administrator,
      target,
      input,
    );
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
    return await this.adminUserModerationService.stopImpersonating(
      currentSession,
      input,
    );
  }

  /**
   * Starts impersonation for the current request's authenticated user and adopts its session cookie.
   * @param target - User entity or identifier to impersonate.
   * @param input - Optional request metadata for the impersonation session.
   * @returns User represented by the adopted impersonation session.
   */
  async impersonateUserSession(
    target: User | string,
    input: ImpersonationOptions = {},
  ): Promise<User> {
    this.authContextService.assertCanChange();
    const administrator = RequestContext.isActive()
      ? RequestContext.get(User)
      : null;
    if (!administrator) {
      throw new ForbiddenException("A user identity is required");
    }
    const result = await this.impersonateUser(administrator, target, input);
    return await this.adoptSession(result.session.token);
  }

  /**
   * Ends impersonation for the current request's active session and restores the administrator cookie.
   * @param input - Optional request metadata for the restored administrator session.
   * @returns Restored administrator, or null when there was no impersonation session.
   */
  async stopImpersonatingSession(
    input: ImpersonationOptions = {},
  ): Promise<User | null> {
    this.authContextService.assertCanChange();
    const session = RequestContext.isActive()
      ? RequestContext.get(Session)
      : null;
    if (!session) {
      throw new ForbiddenException("A user session is required");
    }
    const result = await this.stopImpersonating(session, input);
    return result ? await this.adoptSession(result.session.token) : null;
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
    await this.adminUserCredentialService.setUserPassword(target, newPassword);
  }

  private async adoptSession(token: string): Promise<User> {
    const user = await this.authContextService.adoptSession(token);
    await this.sessionService?.setSessionCookie(token);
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

  private async resolveUser(user: User | string): Promise<User> {
    if (typeof user !== "string") {
      return user;
    }
    const entity = await this.em.findOne(User, { id: user }, { refresh: true });
    if (!entity) {
      throw new NotFoundException("User not found");
    }
    return entity;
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
