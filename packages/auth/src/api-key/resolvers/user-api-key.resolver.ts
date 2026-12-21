import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { ConnectionArgsInterface } from "@nest-boot/graphql-connection";

import { AuthUser } from "../../core/decorators/auth-user.decorator.js";
import { User } from "../../core/entities/user.entity.js";
import { CreateUserApiKeyInput } from "../dtos/create-user-api-key.input.js";
import { CreateUserApiKeyResult } from "../dtos/create-user-api-key-result.object.js";
import { UpdateUserApiKeyInput } from "../dtos/update-user-api-key.input.js";
import { UserApiKeyConnection } from "../dtos/user-api-key.connection.js";
import { UserApiKeyConnectionArgs } from "../dtos/user-api-key-connection.args.js";
import { UserApiKeyPermissionOption } from "../dtos/user-api-key-permission-option.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { UserApiKeyService } from "../services/user-api-key.service.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/** Optional personal credential API. */
@Resolver(() => User)
export class UserApiKeyResolver {
  /** User API-key domain service. */
  readonly apiKeyService: UserApiKeyService;

  /**
   * Creates the user API-key resolver.
   * @param userApiKeyService - Service for validating or managing API keys.
   */
  constructor(userApiKeyService: UserApiKeyService) {
    this.apiKeyService = userApiKeyService;
  }

  /**
   * Lists permission choices for keys owned by the current user.
   * @param user - The user whose account is being accessed.
   * @returns Permission choices and grant availability for user API keys.
   */
  @Query(() => [UserApiKeyPermissionOption], {
    description:
      "Lists permission options available for personal API keys owned by the current authenticated user.",
  })
  userApiKeyPermissions(@AuthUser() user: User): UserApiKeyPermissionOption[] {
    return this.apiKeyService.getUserApiKeyPermissions(user);
  }

  /**
   * Creates a credential and returns its plaintext once.
   * @param input - Requested field values for the operation.
   * @param user - The user whose account is being accessed.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  @Mutation(() => CreateUserApiKeyResult, {
    description:
      "Issues a new personal API key for the current authenticated user and returns its plaintext token once.",
  })
  async createUserApiKey(
    @Args("input", {
      description:
        "Display name, optional expiration, prefix, and scoped permissions.",
    })
    input: CreateUserApiKeyInput,
    @AuthUser() user: User,
  ): Promise<CreateUserApiKeyResult> {
    return await this.apiKeyService.createUserApiKey(user, input);
  }

  /**
   * Updates a credential owned by the current user.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Updated API key metadata without the stored credential hash.
   */
  @Mutation(() => UserApiKey, {
    description:
      "Updates the display name, expiration, or permissions of an active personal API key.",
  })
  async updateUserApiKey(
    @Args("id", {
      type: () => ID,
      description: "ID of the personal API key to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial changes to apply to the personal API key.",
    })
    input: UpdateUserApiKeyInput,
  ): Promise<ApiKeyRecord<UserApiKey>> {
    return await this.apiKeyService.updateUserApiKey(id, input);
  }

  /**
   * Permanently revokes a key while retaining its audit record.
   * @param id - Identifier of the credential.
   * @returns Retained credential metadata.
   */
  @Mutation(() => UserApiKey, {
    description:
      "Permanently revokes a personal API key while retaining its audit metadata.",
  })
  revokeUserApiKey(
    @Args("id", {
      type: () => ID,
      description: "ID of the personal API key to revoke.",
    })
    id: string,
  ) {
    return this.apiKeyService.revokeUserApiKey(id);
  }

  /**
   * Returns an accessible API key owned by the parent user.
   * @param user - The user whose account is being accessed.
   * @param id - Identifier of the record to access.
   * @returns Accessible API key metadata, or null if unavailable.
   */
  @ResolveField(() => UserApiKey, {
    nullable: true,
    description:
      "Finds a personal API key owned by this user by ID, or returns null if not found.",
  })
  async apiKey(
    @Parent() user: User,
    @Args("id", {
      type: () => ID,
      description: "ID of the personal API key to fetch.",
    })
    id: string,
  ): Promise<ApiKeyRecord<UserApiKey> | null> {
    return await this.apiKeyService.getUserApiKey(id, user);
  }

  /**
   * Paginates API keys owned by the parent user.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated API key metadata with credential hashes omitted.
   */
  @ResolveField(() => UserApiKeyConnection, {
    description:
      "Personal API keys owned by this user, including active and revoked keys.",
  })
  async apiKeys(
    @Parent() user: User,
    @Args({ type: () => UserApiKeyConnectionArgs })
    args: ConnectionArgsInterface<ApiKey>,
  ) {
    return await this.apiKeyService.getUserApiKeyConnection(user, args);
  }
}
