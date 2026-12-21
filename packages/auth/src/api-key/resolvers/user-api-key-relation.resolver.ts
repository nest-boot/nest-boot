import { Info, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { GraphQLResolveInfo } from "graphql";

import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { User } from "../../core/entities/user.entity.js";
import { UserService } from "../../core/services/user.service.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { UserApiKeyPermission } from "../enums/user-api-key-permission.enum.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { resolveApiKeyRelation } from "../utils/resolve-api-key-relation.util.js";

/** Authorized user details for user credentials. */
@Resolver(() => UserApiKey)
export class UserApiKeyRelationResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param key - Identity or credential whose stored grants are being presented.
   * @param info - Field metadata from the current schema.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [UserApiKeyPermission], {
    description:
      "Scoped permissions granted to this personal API key (an empty list inherits the owner's allowed permissions).",
  })
  permissions(
    @Parent() key: ApiKeyRecord<UserApiKey>,
    @Info() info: Pick<GraphQLResolveInfo, "returnType">,
  ): string[] {
    return filterPermissionValues(key.permissions, info.returnType);
  }

  constructor(private readonly userService: UserService) {}

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The `User` account that owns this personal API key, or null if unreadable.",
  })
  async user(@Parent() key: ApiKeyRecord<UserApiKey>): Promise<User | null> {
    return await resolveApiKeyRelation(key, key.user, User, (id) =>
      this.userService.getUser(id),
    );
  }

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The user who created this API key, or null if deleted or unreadable.",
  })
  async createdBy(
    @Parent() key: ApiKeyRecord<UserApiKey>,
  ): Promise<User | null> {
    return await resolveApiKeyRelation(key, key.createdByUser, User, (id) =>
      this.userService.getUser(id),
    );
  }

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The user who last modified this API key, or null if unmodified or unreadable.",
  })
  async lastModifiedBy(
    @Parent() key: ApiKeyRecord<UserApiKey>,
  ): Promise<User | null> {
    return await resolveApiKeyRelation(
      key,
      key.lastModifiedByUser,
      User,
      (id) => this.userService.getUser(id),
    );
  }

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The user who permanently revoked this API key, or null while active or if unreadable.",
  })
  async revokedBy(
    @Parent() key: ApiKeyRecord<UserApiKey>,
  ): Promise<User | null> {
    return await resolveApiKeyRelation(key, key.revokedByUser, User, (id) =>
      this.userService.getUser(id),
    );
  }
}
