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
  @Query(() => [UserRoleOption])
  userRoles(): UserRoleOption[] {
    return this.adminUserService.listRoles();
  }

  /**
   * Lists configured user permissions with the current principal's grant availability.
   * @returns User permission choices and whether each may be granted.
   */
  @Query(() => [UserPermissionOption])
  userPermissions(): UserPermissionOption[] {
    return this.adminUserService.listPermissions();
  }

  /**
   * Paginates users using the application's connection definition.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated users matching the query.
   */
  @Query(() => UserConnection)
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
  @Query(() => Count)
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
  @Query(() => User, { nullable: true })
  async user(@Args("id", { type: () => ID }) id: string): Promise<User | null> {
    return await this.userService.getUser(id);
  }

  /**
   * Creates a credential user.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the created user.
   */
  @Mutation(() => CreateUserPayload)
  async createUser(
    @Args("input") input: CreateUserInput,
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
  @Mutation(() => UpdateUserPayload)
  async updateUser(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: UpdateUserInput,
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
  @Mutation(() => SetUserPermissionsPayload)
  async setUserPermissions(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: SetUserPermissionsInput,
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
  @Mutation(() => SetUserRolesPayload)
  async setUserRoles(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: SetUserRolesInput,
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
  @Mutation(() => BanUserPayload)
  async banUser(
    @Args("id", { type: () => ID }) id: string,
    @Args("input", { nullable: true, defaultValue: {} }) input?: BanUserInput,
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
  @Mutation(() => UnbanUserPayload)
  async unbanUser(
    @Args("id", { type: () => ID }) id: string,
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
  @Mutation(() => Boolean)
  async setUserPassword(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: SetUserPasswordInput,
  ): Promise<boolean> {
    await this.adminUserService.setUserPassword(id, input.password);
    return true;
  }

  /**
   * Permanently deletes a user and returns only the deleted user's ID.
   * @param id - Identifier of the record to access.
   * @returns Identifier of the deleted user.
   */
  @Mutation(() => DeleteUserPayload)
  async deleteUser(
    @Args("id", { type: () => ID }) id: string,
  ): Promise<DeleteUserPayload> {
    const user = await this.adminUserService.deleteUser(id);
    return { id: user.id };
  }
}
