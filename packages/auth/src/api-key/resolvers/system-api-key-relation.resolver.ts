import { Info, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { GraphQLResolveInfo } from "graphql";

import { SystemAccountService } from "../../admin/services/system-account.service.js";
import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { User } from "../../core/entities/user.entity.js";
import { UserService } from "../../core/services/user.service.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { SystemApiKeyPermission } from "../enums/system-api-key-permission.enum.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { resolveApiKeyRelation } from "../utils/resolve-api-key-relation.util.js";

/** Authorized systemAccount and user audit details for system credentials. */
@Resolver(() => SystemApiKey)
export class SystemApiKeyRelationResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param key - Identity or credential whose stored grants are being presented.
   * @param info - Field metadata from the current schema.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [SystemApiKeyPermission], {
    description:
      "Explicit platform permissions granted to this API key (an empty list grants no operations).",
  })
  permissions(
    @Parent() key: ApiKeyRecord<SystemApiKey>,
    @Info() info: Pick<GraphQLResolveInfo, "returnType">,
  ): string[] {
    return filterPermissionValues(key.permissions, info.returnType);
  }

  constructor(
    private readonly systemAccountService: SystemAccountService,
    private readonly userService: UserService,
  ) {}

  @ResolveField(() => SystemAccount, {
    nullable: true,
    description:
      "The `SystemAccount` that owns this API key, or null if not readable by the caller.",
  })
  async systemAccount(
    @Parent() key: ApiKeyRecord<SystemApiKey>,
  ): Promise<SystemAccount | null> {
    return await resolveApiKeyRelation(
      key,
      key.systemAccount,
      SystemAccount,
      (id) => this.systemAccountService.getSystemAccount(id),
      false,
    );
  }

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The platform administrator who created this API key, or null if deleted or unreadable.",
  })
  async createdBy(
    @Parent() key: ApiKeyRecord<SystemApiKey>,
  ): Promise<User | null> {
    return await resolveApiKeyRelation(key, key.createdByUser, User, (id) =>
      this.userService.getUser(id),
    );
  }

  @ResolveField(() => User, {
    nullable: true,
    description:
      "The platform administrator who last modified this API key, or null if unmodified or unreadable.",
  })
  async lastModifiedBy(
    @Parent() key: ApiKeyRecord<SystemApiKey>,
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
      "The platform administrator who permanently revoked this API key, or null while active or if unreadable.",
  })
  async revokedBy(
    @Parent() key: ApiKeyRecord<SystemApiKey>,
  ): Promise<User | null> {
    return await resolveApiKeyRelation(key, key.revokedByUser, User, (id) =>
      this.userService.getUser(id),
    );
  }
}
