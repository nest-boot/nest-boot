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

import { CreateSystemApiKeyInput } from "../dtos/create-system-api-key.input.js";
import { CreateSystemApiKeyResult } from "../dtos/create-system-api-key-result.object.js";
import { SystemApiKeyConnection } from "../dtos/system-api-key.connection.js";
import { SystemApiKey } from "../dtos/system-api-key.object.js";
import { SystemApiKeyConnectionArgs } from "../dtos/system-api-key-connection.args.js";
import { SystemApiKeyPermissionOption } from "../dtos/system-api-key-permission-option.object.js";
import { UpdateSystemApiKeyInput } from "../dtos/update-system-api-key.input.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKeyService } from "../services/system-api-key.service.js";

/** Optional system-account credential API. */
@Resolver(() => SystemAccount)
export class SystemApiKeyResolver {
  /**
   * Creates this resolver.
   * @param systemApiKeyService - System credential administration.
   */
  constructor(private readonly systemApiKeyService: SystemApiKeyService) {}

  /**
   * Lists key grant defaults and ceilings for the parent account.
   * @param account - Owning system account.
   * @returns Configured permission choices bounded by account and issuer.
   */
  @ResolveField(() => [SystemApiKeyPermissionOption], {
    description:
      "API key permission options available within this system account's permission ceiling.",
  })
  apiKeyPermissions(@Parent() account: SystemAccount) {
    return this.systemApiKeyService.getSystemApiKeyPermissions(account.id);
  }

  /**
   * Lists configured key grants for creation or a selected account.
   * @param systemAccountId - Optional account permission ceiling.
   * @param apiKeyId - Optional key whose account bounds the available grants.
   * @returns Permission options bounded by configuration and issuer grants.
   */
  @Query(() => [SystemApiKeyPermissionOption], {
    description:
      "Lists permission options available when creating or editing a system-account API key.",
  })
  systemApiKeyPermissions(
    @Args("systemAccountId", {
      type: () => ID,
      nullable: true,
      description:
        "Optional `SystemAccount` UUID bounding the returned grantable permissions.",
    })
    systemAccountId?: string,
    @Args("apiKeyId", {
      type: () => ID,
      nullable: true,
      description:
        "Optional existing `SystemApiKey` UUID whose owning system account bounds the returned grantable permissions.",
    })
    apiKeyId?: string,
  ) {
    return this.systemApiKeyService.getSystemApiKeyPermissions(
      systemAccountId ?? undefined,
      apiKeyId ?? undefined,
    );
  }

  /**
   * Lists system keys across independent accounts.
   * @param args - Cursor pagination, filtering and ordering arguments.
   * @returns Authorized system credential metadata without hashes.
   */
  @Query(() => SystemApiKeyConnection, {
    description:
      "Lists system-account API keys across platform system accounts, with secret key hashes omitted.",
  })
  systemApiKeys(
    @Args({ type: () => SystemApiKeyConnectionArgs })
    args: ConnectionArgsInterface<ApiKey>,
  ) {
    return this.systemApiKeyService.getSystemApiKeyConnection(undefined, args);
  }

  /**
   * Lists credentials owned by the parent system identity.
   * @param account - System account whose credential metadata is requested.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of credential metadata belonging to the parent system account.
   */
  @ResolveField(() => SystemApiKeyConnection, {
    description:
      "API keys owned by this system account, including active and revoked keys.",
  })
  apiKeys(
    @Parent() account: SystemAccount,
    @Args({ type: () => SystemApiKeyConnectionArgs })
    args: ConnectionArgsInterface<ApiKey>,
  ) {
    return this.systemApiKeyService.getSystemApiKeyConnection(account.id, args);
  }

  /**
   * Returns credential metadata without its stored hash.
   * @param id - Identifier of the target record.
   * @returns Credential metadata, or null when it is unavailable.
   */
  @Query(() => SystemApiKey, {
    nullable: true,
    description:
      "Finds public metadata for a system-account API key by UUID, or returns null if not found.",
  })
  systemApiKey(
    @Args("id", {
      type: () => ID,
      description: "UUID of the system-account API key to fetch.",
    })
    id: string,
  ) {
    return this.systemApiKeyService.getSystemApiKey(id);
  }

  /**
   * Returns a newly issued plaintext credential once.
   * @param input - Requested metadata and permission changes.
   * @returns Created credential with its one-time plaintext key.
   */
  @Mutation(() => CreateSystemApiKeyResult, {
    description:
      "Issues a new system-account API key and returns its plaintext token once.",
  })
  createSystemApiKey(
    @Args("input", {
      description:
        "Owning system account (optional), display name, expiration, prefix, and permissions.",
    })
    input: CreateSystemApiKeyInput,
  ) {
    return this.systemApiKeyService.createSystemApiKey(input);
  }

  /**
   * Updates a system credential's grants or metadata.
   * @param id - Identifier of the target record.
   * @param input - Requested metadata and permission changes.
   * @returns Updated credential metadata without its hash.
   */
  @Mutation(() => SystemApiKey, {
    description:
      "Updates the display name, expiration, or permissions of an active system-account API key.",
  })
  updateSystemApiKey(
    @Args("id", {
      type: () => ID,
      description: "UUID of the system-account API key to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial changes to apply to the system API key.",
    })
    input: UpdateSystemApiKeyInput,
  ) {
    return this.systemApiKeyService.updateSystemApiKey(id, input);
  }

  /**
   * Permanently revokes a key while retaining its audit record.
   * @param id - Identifier of the credential.
   * @returns Retained credential metadata.
   */
  @Mutation(() => SystemApiKey, {
    description:
      "Permanently revokes a system-account API key while retaining its audit metadata.",
  })
  revokeSystemApiKey(
    @Args("id", {
      type: () => ID,
      description: "UUID of the system-account API key to revoke.",
    })
    id: string,
  ) {
    return this.systemApiKeyService.revokeSystemApiKey(id);
  }
}
