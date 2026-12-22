import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";
import {
  type ConnectionArgsInterface,
  Count,
  type CountArgsInterface,
} from "@nest-boot/graphql-connection";

import { UserConnection } from "../../core/dtos/user.connection.js";
import { UserConnectionArgs } from "../../core/dtos/user-connection.args.js";
import { UserCountArgs } from "../../core/dtos/user-count.args.js";
import { User } from "../../core/entities/user.entity.js";
import { UserService } from "../../core/services/user.service.js";
import { UserBanInput } from "../dtos/user-ban.input.js";
import { UserBanPayload } from "../dtos/user-ban-payload.object.js";
import { UserCreateInput } from "../dtos/user-create.input.js";
import { UserCreatePayload } from "../dtos/user-create-payload.object.js";
import { UserDeletePayload } from "../dtos/user-delete-payload.object.js";
import { UserPasswordSetInput } from "../dtos/user-password-set.input.js";
import { UserPermissionOption } from "../dtos/user-permission-option.object.js";
import { UserPermissionsSetInput } from "../dtos/user-permissions-set.input.js";
import { UserPermissionsSetPayload } from "../dtos/user-permissions-set-payload.object.js";
import { UserRoleOption } from "../dtos/user-role-option.object.js";
import { UserRolesSetInput } from "../dtos/user-roles-set.input.js";
import { UserRolesSetPayload } from "../dtos/user-roles-set-payload.object.js";
import { UserUnbanPayload } from "../dtos/user-unban-payload.object.js";
import { UserUpdateInput } from "../dtos/user-update.input.js";
import { UserUpdatePayload } from "../dtos/user-update-payload.object.js";
import { AdminUserService } from "../services/admin-user.service.js";

/** Optional user administration API. */
@Resolver(() => User)
export class AdminUserResolver {
  /**
   * Creates this resolver.
   * @param adminUserService - Authorized user administration mutations and grant catalogs.
   * @param userService - Authorized user read queries.
   */
  constructor(
    private readonly adminUserService: AdminUserService,
    private readonly userService: UserService,
  ) {}

  /**
   * Lists configured user roles with the current principal's grant availability.
   * @returns User role choices and whether each may be granted.
   */
  @Query(() => [UserRoleOption], {
    description:
      "Lists configured platform user roles and whether the current caller can assign each role.",
  })
  userRoles(): UserRoleOption[] {
    return this.adminUserService.listRoles();
  }

  /**
   * Lists configured user permissions with the current principal's grant availability.
   * @returns User permission choices and whether each may be granted.
   */
  @Query(() => [UserPermissionOption], {
    description:
      "Lists configured platform user permissions and whether the current caller can grant each permission.",
  })
  userPermissions(): UserPermissionOption[] {
    return this.adminUserService.listPermissions();
  }

  /**
   * Paginates users using the application's connection definition.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated users matching the query.
   */
  @Query(() => UserConnection, {
    description:
      "Lists platform user accounts visible to the caller, with cursor pagination, sorting, and filtering.",
  })
  async users(
    @Args({ type: () => UserConnectionArgs })
    args: ConnectionArgsInterface<User>,
  ) {
    return await this.userService.getUserConnection(args);
  }

  /**
   * Counts users using the same filters as the list.
   * @param args - The search and filter arguments.
   * @returns The bounded user count.
   */
  @Query(() => Count, {
    description:
      "Counts platform user accounts matching the supplied search and filter criteria.",
  })
  async usersCount(
    @Args({ type: () => UserCountArgs }) args: CountArgsInterface<User>,
  ): Promise<Count> {
    return await this.userService.getUserCount(args);
  }

  /**
   * Returns a user by identifier.
   * @param id - Identifier of the record to access.
   * @returns Matching user, or null if unavailable.
   */
  @Query(() => User, {
    nullable: true,
    description:
      "Finds a platform user account by ID, or returns null if not found or inaccessible.",
  })
  async user(
    @Args("id", {
      type: () => ID,
      description: "ID of the platform user account to fetch.",
    })
    id: string,
  ): Promise<User | null> {
    return await this.userService.getUser(id);
  }

  /**
   * Creates a credential user.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the created user.
   */
  @Mutation(() => UserCreatePayload, {
    description:
      "Administratively creates a new platform user account with credential login.",
  })
  async userCreate(
    @Args("input", {
      description:
        "Email, display name, initial password, and optional roles or permissions.",
    })
    input: UserCreateInput,
  ): Promise<UserCreatePayload> {
    const user = await this.adminUserService.createUser(input);
    return { id: user.id };
  }

  /**
   * Updates mutable user profile fields.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the updated user.
   */
  @Mutation(() => UserUpdatePayload, {
    description:
      "Administratively updates profile or email fields on a platform user account.",
  })
  async userUpdate(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial user profile fields to update.",
    })
    input: UserUpdateInput,
  ): Promise<UserUpdatePayload> {
    const user = await this.adminUserService.updateUser(id, { ...input });
    return { id: user.id };
  }

  /**
   * Replaces the direct permissions assigned to a user.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the user whose permissions were replaced.
   */
  @Mutation(() => UserPermissionsSetPayload, {
    description:
      "Replaces the explicit platform permission overrides stored on a user account.",
  })
  async userPermissionsSet(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account whose permissions will be replaced.",
    })
    id: string,
    @Args("input", {
      description: "Complete replacement list of platform permissions.",
    })
    input: UserPermissionsSetInput,
  ): Promise<UserPermissionsSetPayload> {
    const user = await this.adminUserService.setUserPermissions(
      id,
      input.permissions,
    );
    return { id: user.id };
  }

  /**
   * Replaces the application roles assigned to a user.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the user whose roles were replaced.
   */
  @Mutation(() => UserRolesSetPayload, {
    description: "Replaces the platform roles assigned to a user account.",
  })
  async userRolesSet(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account whose roles will be replaced.",
    })
    id: string,
    @Args("input", {
      description: "Complete replacement list of platform roles.",
    })
    input: UserRolesSetInput,
  ): Promise<UserRolesSetPayload> {
    const user = await this.adminUserService.setUserRoles(id, input.roles);
    return { id: user.id };
  }

  /**
   * Bans a user and revokes their sessions.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the banned user.
   */
  @Mutation(() => UserBanPayload, {
    description:
      "Bans a user account from authenticating and revokes all of their active sessions.",
  })
  async userBan(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account to ban.",
    })
    id: string,
    @Args("input", {
      nullable: true,
      defaultValue: {},
      description: "Optional ban reason and duration in seconds.",
    })
    input?: UserBanInput,
  ): Promise<UserBanPayload> {
    const user = await this.adminUserService.banUser(id, {
      banExpiresIn: input?.expiresIn,
      banReason: input?.reason,
    });
    return { id: user.id };
  }

  /**
   * Removes an active user ban.
   * @param id - Identifier of the record to access.
   * @returns Identifier of the unbanned user.
   */
  @Mutation(() => UserUnbanPayload, {
    description: "Lifts an active ban on a platform user account.",
  })
  async userUnban(
    @Args("id", {
      type: () => ID,
      description: "ID of the banned user account to restore.",
    })
    id: string,
  ): Promise<UserUnbanPayload> {
    const user = await this.adminUserService.unbanUser(id);
    return { id: user.id };
  }

  /**
   * Replaces a user's credential password.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Whether the password was replaced successfully.
   */
  @Mutation(() => Boolean, {
    description:
      "Administratively replaces the credential password for a user account.",
  })
  async userPasswordSet(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account whose password will be set.",
    })
    id: string,
    @Args("input", {
      description: "Replacement credential password.",
    })
    input: UserPasswordSetInput,
  ): Promise<boolean> {
    await this.adminUserService.setUserPassword(id, input.password);
    return true;
  }

  /**
   * Permanently deletes a user and returns only the deleted user's ID.
   * @param id - Identifier of the record to access.
   * @returns Identifier of the deleted user.
   */
  @Mutation(() => UserDeletePayload, {
    description: "Permanently deletes a platform user account by ID.",
  })
  async userDelete(
    @Args("id", {
      type: () => ID,
      description: "ID of the user account to permanently delete.",
    })
    id: string,
  ): Promise<UserDeletePayload> {
    const user = await this.adminUserService.deleteUser(id);
    return { id: user.id };
  }
}
