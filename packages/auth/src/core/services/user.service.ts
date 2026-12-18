import { EntityManager } from "@mikro-orm/core";
import type { EntityManager as SqlEntityManager } from "@mikro-orm/sql";
import {
  type ConnectionArgsInterface,
  ConnectionManager,
  type ConnectionResult,
  type Count,
  type CountArgsInterface,
} from "@nest-boot/graphql-connection";
import { Inject, Injectable } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { getCountAuthorization } from "../../common/utils/get-count-authorization.util.js";
import { resolveUserPermissions } from "../../common/utils/resolve-user-permissions.util.js";
import {
  DEFAULT_MAX_PASSWORD_LENGTH,
  DEFAULT_MIN_PASSWORD_LENGTH,
  DEFAULT_USER_ADMIN_ROLES,
  DEFAULT_USER_ROLE,
} from "../constants/user.constants.js";
import type { PasswordPolicy } from "../dtos/password-policy.object.js";
import { UserConnection } from "../dtos/user.connection.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import type { UserHasPermissionsOptions } from "../interfaces/user-has-permissions-options.interface.js";
import { UserRepository } from "../repositories/user.repository.js";

/** Core user queries, password policy lookup, and effective permission inspection. */
@Injectable()
export class UserService {
  /**
   * Creates a new UserService instance.
   * @param userRepository - Repository for user records.
   * @param em - Entity manager used for persistence.
   * @param options - Authentication module configuration.
   */
  constructor(
    private readonly userRepository: UserRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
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
   * Gets a user by identifier within the request's RLS scope.
   * @param userId - Identifier of the user that owns the resource.
   * @returns Matching user, or null if no user has that identifier.
   */
  @PreAuthorize("read", User)
  @PostAuthorize("read")
  async getUser(userId: string): Promise<User | null> {
    return await this.userRepository.findOne({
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
    return await this.userRepository.findOne({
      email: email.trim().toLowerCase(),
    });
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
   * Resolves permissions inherited from roles plus direct user permissions.
   * @param user - The user whose account is being accessed.
   * @returns Union of the user's role permissions and direct permissions.
   */
  getEffectiveUserPermissions(user: User): string[] {
    return resolveUserPermissions(this.options, user);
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
      this.options.features?.user?.adminRoles ?? DEFAULT_USER_ADMIN_ROLES,
    );
    const defaultRole =
      this.options.features?.user?.defaultRole ?? DEFAULT_USER_ROLE;
    return (user.roles ?? [defaultRole]).some((role) => adminRoles.has(role));
  }
}
