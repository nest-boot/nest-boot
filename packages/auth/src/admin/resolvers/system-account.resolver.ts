import {
  Args,
  ID,
  Info,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { ConnectionArgsInterface } from "@nest-boot/graphql-connection";
import type { GraphQLResolveInfo } from "graphql";

import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { CreateSystemAccountInput } from "../dtos/create-system-account.input.js";
import { SystemAccountConnection } from "../dtos/system-account.connection.js";
import { SystemAccountConnectionArgs } from "../dtos/system-account-connection.args.js";
import { SystemAccountPermissionOption } from "../dtos/system-account-permission-option.object.js";
import { UpdateSystemAccountInput } from "../dtos/update-system-account.input.js";
import { SystemAccountPermission } from "../enums/system-account-permission.enum.js";
import { SystemAccountService } from "../services/system-account.service.js";

/** Optional independent system-account administration. */
@Resolver(() => SystemAccount)
export class SystemAccountResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param account - Identity or credential whose stored grants are being presented.
   * @param info - Field metadata from the current schema.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [SystemAccountPermission], {
    description:
      "Explicit platform permission ceiling granted to this system account.",
  })
  permissions(
    @Parent() account: SystemAccount,
    @Info() info: Pick<GraphQLResolveInfo, "returnType">,
  ): string[] {
    return filterPermissionValues(account.permissions, info.returnType);
  }

  /**
   * Creates this resolver.
   * @param systemAccountService - System identity administration.
   */
  constructor(private readonly systemAccountService: SystemAccountService) {}

  /**
   * Lists platform grants available to the administrator creating an account.
   * @returns Permission choices with the current issuer ceiling.
   */
  @Query(() => [SystemAccountPermissionOption], {
    description:
      "Lists platform permissions configurable on system accounts and whether the caller can grant each one.",
  })
  systemAccountPermissions() {
    return this.systemAccountService.getSystemAccountPermissions();
  }

  /**
   * Finds one system account.
   * @param id - Identifier of the target record.
   * @returns Authorized system account, or null when it is unavailable.
   */
  @Query(() => SystemAccount, {
    nullable: true,
    description:
      "Finds a platform system account by UUID, or returns null if not found.",
  })
  systemAccount(
    @Args("id", {
      type: () => ID,
      description: "UUID of the system account to fetch.",
    })
    id: string,
  ) {
    return this.systemAccountService.getSystemAccount(id);
  }

  /**
   * Paginates all system identities.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of authorized system accounts.
   */
  @Query(() => SystemAccountConnection, {
    description:
      "Lists platform system accounts with cursor pagination, sorting, and filtering.",
  })
  systemAccounts(
    @Args({ type: () => SystemAccountConnectionArgs })
    args: ConnectionArgsInterface<SystemAccount>,
  ) {
    return this.systemAccountService.getSystemAccountConnection(args);
  }

  /**
   * Creates a system identity.
   * @param input - Requested metadata and permission changes.
   * @returns Created independent system identity.
   */
  @Mutation(() => SystemAccount, {
    description:
      "Creates a new non-interactive platform system account owned independently of individual users.",
  })
  createSystemAccount(
    @Args("input", {
      description: "Display name and platform permission ceiling.",
    })
    input: CreateSystemAccountInput,
  ) {
    return this.systemAccountService.createSystemAccount(input);
  }

  /**
   * Changes or disables a system identity.
   * @param id - Identifier of the target record.
   * @param input - Requested metadata and permission changes.
   * @returns Persisted system identity after the changes.
   */
  @Mutation(() => SystemAccount, {
    description:
      "Updates the name, enabled state, or platform permission ceiling of a system account.",
  })
  updateSystemAccount(
    @Args("id", {
      type: () => ID,
      description: "UUID of the system account to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial changes to apply to the system account.",
    })
    input: UpdateSystemAccountInput,
  ) {
    return this.systemAccountService.updateSystemAccount(id, input);
  }

  /**
   * Deletes an identity and its credentials.
   * @param id - Identifier of the target record.
   * @returns Metadata of the deleted system identity.
   */
  @Mutation(() => SystemAccount, {
    description:
      "Permanently deletes a platform system account and invalidates all of its API keys.",
  })
  deleteSystemAccount(
    @Args("id", {
      type: () => ID,
      description: "UUID of the system account to delete.",
    })
    id: string,
  ) {
    return this.systemAccountService.deleteSystemAccount(id);
  }
}
