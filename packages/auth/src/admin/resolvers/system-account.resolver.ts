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

import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { SystemAccountConnection } from "../dtos/system-account.connection.js";
import { SystemAccountConnectionArgs } from "../dtos/system-account-connection.args.js";
import { SystemAccountPermission } from "../enums/system-account-permission.enum.js";
import { CreateSystemAccountInput } from "../inputs/create-system-account.input.js";
import { UpdateSystemAccountInput } from "../inputs/update-system-account.input.js";
import { SystemAccountPermissionOption } from "../objects/system-account-permission-option.object.js";
import { SystemAccountService } from "../services/system-account.service.js";

/** Optional independent system-account administration. */
@Resolver(() => SystemAccount)
export class SystemAccountResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param account - Identity or credential whose stored grants are being presented.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [SystemAccountPermission])
  permissions(@Parent() account: SystemAccount): SystemAccountPermission[] {
    return filterPermissionValues(account.permissions, SystemAccountPermission);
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
  @Query(() => [SystemAccountPermissionOption])
  systemAccountPermissions() {
    return this.systemAccountService.getSystemAccountPermissions();
  }

  /**
   * Finds one system account.
   * @param id - Identifier of the target record.
   * @returns Authorized system account, or null when it is unavailable.
   */
  @Query(() => SystemAccount, { nullable: true })
  systemAccount(@Args("id", { type: () => ID }) id: string) {
    return this.systemAccountService.getSystemAccount(id);
  }

  /**
   * Paginates all system identities.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of authorized system accounts.
   */
  @Query(() => SystemAccountConnection)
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
  @Mutation(() => SystemAccount)
  createSystemAccount(@Args("input") input: CreateSystemAccountInput) {
    return this.systemAccountService.createSystemAccount(input);
  }

  /**
   * Changes or disables a system identity.
   * @param id - Identifier of the target record.
   * @param input - Requested metadata and permission changes.
   * @returns Persisted system identity after the changes.
   */
  @Mutation(() => SystemAccount)
  updateSystemAccount(
    @Args("id", { type: () => ID }) id: string,
    @Args("input") input: UpdateSystemAccountInput,
  ) {
    return this.systemAccountService.updateSystemAccount(id, input);
  }

  /**
   * Deletes an identity and its credentials.
   * @param id - Identifier of the target record.
   * @returns Metadata of the deleted system identity.
   */
  @Mutation(() => SystemAccount)
  deleteSystemAccount(@Args("id", { type: () => ID }) id: string) {
    return this.systemAccountService.deleteSystemAccount(id);
  }
}
