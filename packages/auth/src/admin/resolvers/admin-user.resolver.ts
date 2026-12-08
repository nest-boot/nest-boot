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
import { BanUserInput } from "../dtos/ban-user.input.js";
import { BanUserPayload } from "../dtos/ban-user-payload.object.js";
import { CreateUserInput } from "../dtos/create-user.input.js";
import { CreateUserPayload } from "../dtos/create-user-payload.object.js";
import { DeleteUserPayload } from "../dtos/delete-user-payload.object.js";
import { SetUserPasswordInput } from "../dtos/set-user-password.input.js";
import { SetUserPermissionsInput } from "../dtos/set-user-permissions.input.js";
import { SetUserPermissionsPayload } from "../dtos/set-user-permissions-payload.object.js";
import { SetUserRolesInput } from "../dtos/set-user-roles.input.js";
import { SetUserRolesPayload } from "../dtos/set-user-roles-payload.object.js";
import { UnbanUserPayload } from "../dtos/unban-user-payload.object.js";
import { UpdateUserInput } from "../dtos/update-user.input.js";
import { UpdateUserPayload } from "../dtos/update-user-payload.object.js";
import { UserPermissionOption } from "../dtos/user-permission-option.object.js";
import { UserRoleOption } from "../dtos/user-role-option.object.js";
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
      "Finds a platform user account by UUID, or returns null if not found or inaccessible.",
  })
  async user(
    @Args("id", {
      type: () => ID,
      description: "UUID of the platform user account to fetch.",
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
  @Mutation(() => CreateUserPayload, {
    description:
      "Administratively creates a new platform user account with credential login.",
  })
  async createUser(
    @Args("input", {
      description:
        "Email, display name, initial password, and optional roles or permissions.",
    })
    input: CreateUserInput,
  ): Promise<CreateUserPayload> {
    const user = await this.adminUserService.createUser(input);
    return { id: user.id };
  }

  /**
   * Updates mutable user profile fields.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the updated user.
   */
  @Mutation(() => UpdateUserPayload, {
    description:
      "Administratively updates profile or email fields on a platform user account.",
  })
  async updateUser(
    @Args("id", {
      type: () => ID,
      description: "UUID of the user account to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial user profile fields to update.",
    })
    input: UpdateUserInput,
  ): Promise<UpdateUserPayload> {
    const user = await this.adminUserService.updateUser(id, { ...input });
    return { id: user.id };
  }

  /**
   * Replaces the direct permissions assigned to a user.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the user whose permissions were replaced.
   */
  @Mutation(() => SetUserPermissionsPayload, {
    description:
      "Replaces the explicit platform permission overrides stored on a user account.",
  })
  async setUserPermissions(
    @Args("id", {
      type: () => ID,
      description:
        "UUID of the user account whose permissions will be replaced.",
    })
    id: string,
    @Args("input", {
      description: "Complete replacement list of platform permissions.",
    })
    input: SetUserPermissionsInput,
  ): Promise<SetUserPermissionsPayload> {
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
  @Mutation(() => SetUserRolesPayload, {
    description: "Replaces the platform roles assigned to a user account.",
  })
  async setUserRoles(
    @Args("id", {
      type: () => ID,
      description: "UUID of the user account whose roles will be replaced.",
    })
    id: string,
    @Args("input", {
      description: "Complete replacement list of platform roles.",
    })
    input: SetUserRolesInput,
  ): Promise<SetUserRolesPayload> {
    const user = await this.adminUserService.setUserRoles(id, input.roles);
    return { id: user.id };
  }

  /**
   * Bans a user and revokes their sessions.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the banned user.
   */
  @Mutation(() => BanUserPayload, {
    description:
      "Bans a user account from authenticating and revokes all of their active sessions.",
  })
  async banUser(
    @Args("id", {
      type: () => ID,
      description: "UUID of the user account to ban.",
    })
    id: string,
    @Args("input", {
      nullable: true,
      defaultValue: {},
      description: "Optional ban reason and duration in seconds.",
    })
    input?: BanUserInput,
  ): Promise<BanUserPayload> {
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
  @Mutation(() => UnbanUserPayload, {
    description: "Lifts an active ban on a platform user account.",
  })
  async unbanUser(
    @Args("id", {
      type: () => ID,
      description: "UUID of the banned user account to restore.",
    })
    id: string,
  ): Promise<UnbanUserPayload> {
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
  async setUserPassword(
    @Args("id", {
      type: () => ID,
      description: "UUID of the user account whose password will be set.",
    })
    id: string,
    @Args("input", {
      description: "Replacement credential password.",
    })
    input: SetUserPasswordInput,
  ): Promise<boolean> {
    await this.adminUserService.setUserPassword(id, input.password);
    return true;
  }

  /**
   * Permanently deletes a user and returns only the deleted user's ID.
   * @param id - Identifier of the record to access.
   * @returns Identifier of the deleted user.
   */
  @Mutation(() => DeleteUserPayload, {
    description: "Permanently deletes a platform user account by UUID.",
  })
  async deleteUser(
    @Args("id", {
      type: () => ID,
      description: "UUID of the user account to permanently delete.",
    })
    id: string,
  ): Promise<DeleteUserPayload> {
    const user = await this.adminUserService.deleteUser(id);
    return { id: user.id };
  }
}
