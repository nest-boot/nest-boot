import {
  EntityManager,
  type FilterObject,
  ref,
  Reference,
} from "@mikro-orm/core";
import type {
  ConnectionResult,
  Count,
  CountArgsInterface,
} from "@nest-boot/graphql-connection";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { assertApiKeyPermissionCeiling } from "../../common/utils/assert-api-key-permission-ceiling.util.js";
import { assertPermissionCeiling } from "../../common/utils/assert-permission-ceiling.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { resolveUserPermissions } from "../../common/utils/resolve-user-permissions.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import { UserApiKeyConnection } from "../dtos/user-api-key.connection.js";
import type { UserApiKeyConnectionArgs } from "../dtos/user-api-key-connection.args.js";
import type { UserApiKeyPermissionOption } from "../dtos/user-api-key-permission-option.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import type { CreateApiKeyOptions } from "../interfaces/create-api-key-options.interface.js";
import type { CreatedApiKey } from "../interfaces/created-api-key.interface.js";
import type { UpdateApiKeyOptions } from "../interfaces/update-api-key-options.interface.js";
import { UserApiKeyRepository } from "../repositories/user-api-key.repository.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { assertApiKeyFeature } from "../utils/assert-api-key-feature.util.js";
import { authorizeApiKeyConnection } from "../utils/authorize-api-key-connection.util.js";
import { normalizeApiKeyPermissions } from "../utils/normalize-api-key-permissions.util.js";
import { resolveApiKeyPermissionCatalog } from "../utils/resolve-api-key-permission-catalog.util.js";
import { toApiKeyRecord } from "../utils/to-api-key-record.util.js";
import { ApiKeyService } from "./api-key.service.js";

/** Manages user-owned API keys within the current request's authorization scope. */
@Injectable()
export class UserApiKeyService {
  private readonly logger = new Logger(UserApiKeyService.name);

  /**
   * Creates an API-key domain service.
   * @param userApiKeyRepository - Repository for user API keys.
   * @param em - Entity manager used for persistence.
   * @param authOptions - Authentication module configuration.
   * @param apiKeyService - Shared credential persistence service.
   */
  constructor(
    private readonly userApiKeyRepository: UserApiKeyRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
    private readonly apiKeyService: ApiKeyService,
  ) {}

  /**
   * Lists user-key grants subject to configuration and the current credential's ceiling.
   * @param user - The user whose account is being accessed.
   * @returns User API key permission choices with defaults and grant availability.
   */
  getUserApiKeyPermissions(user: User): UserApiKeyPermissionOption[] {
    assertApiKeyFeature(this.authOptions, "userApiKey");
    assertCurrentUser(user);
    const { permissions, allowed, defaults } = resolveApiKeyPermissionCatalog(
      this.authOptions,
      "user",
    );
    const allowedSet = new Set(allowed);
    const userPermissions = new Set(
      resolveAuthCatalog(this.authOptions, "user").permissions,
    );
    const ceiling = resolveRequestPermissions(this.authOptions).apiKey;
    return permissions.map((permission) => ({
      permission,
      default: defaults.includes(permission),
      grantable:
        allowedSet.has(permission) &&
        (!userPermissions.has(permission) ||
          canGrantPermissions(this.authOptions, "user", [permission])) &&
        (ceiling === null || ceiling.includes(permission)),
    }));
  }

  /**
   * Returns a user-owned API key when it belongs to the current user.
   * @param id - Identifier of the record to access.
   * @param user - The user whose account is being accessed.
   * @returns Matching API key metadata with the credential hash omitted, or null.
   */
  async getUserApiKey(
    id: string,
    user: User,
  ): Promise<ApiKeyRecord<UserApiKey> | null> {
    assertApiKeyFeature(this.authOptions, "userApiKey");
    assertCurrentUser(user);
    authorize("read", UserApiKey);
    const apiKey = await this.getVisibleApiKey(id, user);
    if (apiKey) {
      authorize("read", apiKey);
    }
    return apiKey ? toApiKeyRecord(apiKey) : null;
  }

  /**
   * Paginates current-user keys after applying ownership and permission ceilings.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated user API key metadata with credential hashes omitted.
   */
  async getUserApiKeyConnection(
    user: User,
    args: UserApiKeyConnectionArgs,
  ): Promise<ConnectionResult<ApiKeyRecord<UserApiKey>>> {
    const connection = await UserApiKeyConnection.find(args, {
      where: this.readableKeys(user),
    });
    return authorizeApiKeyConnection(connection, UserApiKey);
  }

  /**
   * Counts keys visible to the current user and credential.
   * @param user - Current owner.
   * @param args - Search and filter criteria.
   * @returns Bounded count of matching keys.
   */
  async getUserApiKeyCount(
    user: User,
    args: CountArgsInterface<ApiKey>,
  ): Promise<Count> {
    return await UserApiKeyConnection.count(args, {
      where: this.readableKeys(user),
    });
  }

  private readableKeys(user: User) {
    assertApiKeyFeature(this.authOptions, "userApiKey");
    assertCurrentUser(user);
    authorize("read", UserApiKey);
    return this.getOwnedListFilter(user);
  }

  /**
   * Creates an API key owned by a user.
   * @param user - The user whose account is being accessed.
   * @param options - Configuration for this operation.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  async createUserApiKey(
    user: User,
    options: CreateApiKeyOptions,
  ): Promise<CreatedApiKey<UserApiKey>> {
    assertApiKeyFeature(this.authOptions, "userApiKey");
    assertCurrentUser(user);
    authorize("write", UserApiKey);
    const permissions = normalizeApiKeyPermissions(
      this.authOptions,
      "user",
      options.permissions,
    );
    this.assertUserPermissionCeiling(user, permissions);
    return await this.createKey(user, options, permissions);
  }

  /**
   * Updates an API key owned by the current user.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Updated API key metadata without the stored credential hash.
   */
  async updateUserApiKey(
    id: string,
    input: UpdateApiKeyOptions,
  ): Promise<ApiKeyRecord<UserApiKey>> {
    assertApiKeyFeature(this.authOptions, "userApiKey");
    authorize("write", UserApiKey);
    const apiKey = await this.findWritableApiKey(id);
    authorize("write", apiKey);
    if (apiKey.revokedAt) {
      throw new BadRequestException("API key is revoked");
    }
    const user = this.unwrapUser(apiKey);
    const permissions =
      input.permissions === undefined
        ? undefined
        : normalizeApiKeyPermissions(
            this.authOptions,
            "user",
            input.permissions ?? [],
          );
    // Naming a key must not rewrite or expand retired grants.
    // Expiration changes can restore access to an expired key, so validate them.
    if (permissions !== undefined || input.expiresAt !== undefined) {
      const finalPermissions =
        permissions ??
        normalizeApiKeyPermissions(
          this.authOptions,
          "user",
          apiKey.permissions ?? [],
        );
      this.assertUserPermissionCeiling(user, finalPermissions);
    }
    return toApiKeyRecord(
      await this.apiKeyService.update(apiKey, input, permissions, {
        user,
      }),
    );
  }

  /**
   * Permanently revokes a credential while retaining its audit metadata.
   * @param id - Identifier of the credential.
   * @returns Retained metadata with its revocation timestamp.
   */
  async revokeUserApiKey(id: string): Promise<ApiKeyRecord<UserApiKey>> {
    assertApiKeyFeature(this.authOptions, "userApiKey");
    authorize("write", UserApiKey);
    const key = await this.findWritableApiKey(id);
    authorize("write", key);
    return toApiKeyRecord(
      await this.apiKeyService.revoke(key, {
        user: this.unwrapUser(key),
      }),
    );
  }

  private async createKey(
    user: User,
    options: CreateApiKeyOptions,
    permissions: string[],
  ): Promise<CreatedApiKey<UserApiKey>> {
    const { apiKey, data } = this.apiKeyService.prepareCreation(
      options,
      permissions,
      this.authOptions.features?.apiKey?.user?.defaultPrefix ?? "uak_",
    );
    const actorRef = ref(User, user);
    const now = new Date();
    const entity = await this.em.transactional(
      async (em) => {
        const entity = this.userApiKeyRepository.create({
          ...data,
          user,
          createdByUser: actorRef,
          lastModifiedAt: now,
          lastModifiedByUser: actorRef,
        });
        this.apiKeyService.authorizeCreation(entity, options);
        await em.persist(entity).flush();
        return entity;
      },
      { clear: true },
    );
    this.logger.log("API key created", {
      apiKeyId: entity.id,
      userId: user.id,
    });
    return { apiKey, entity: toApiKeyRecord(entity) };
  }

  private async getVisibleApiKey(
    id: string,
    user: User,
  ): Promise<ApiKeyRecord<UserApiKey> | null> {
    const apiKey = await this.userApiKeyRepository.findOne(
      {
        $and: [{ id }, this.getOwnedListFilter(user)],
      },
      { filters: false, populate: ["user"] },
    );
    if (!(apiKey instanceof UserApiKey)) {
      return null;
    }
    this.assertUser(apiKey, user);
    assertApiKeyPermissionCeiling(this.authOptions, apiKey.permissions ?? []);
    return apiKey;
  }

  private async findWritableApiKey(
    id: string,
  ): Promise<ApiKeyRecord<UserApiKey>> {
    const apiKey = await this.userApiKeyRepository.findOne(
      { id },
      {
        filters: false,
        populate: ["user"],
        refresh: true,
      },
    );
    if (!(apiKey instanceof UserApiKey)) {
      throw new NotFoundException("API key not found");
    }
    assertCurrentUser(this.unwrapUser(apiKey));
    assertApiKeyPermissionCeiling(this.authOptions, apiKey.permissions ?? []);
    return apiKey;
  }

  private getOwnedListFilter(user: User): FilterObject<UserApiKey> {
    const ceiling = resolveRequestPermissions(this.authOptions).apiKey;
    return {
      user,
      ...(ceiling !== null
        ? { permissions: { $contained: ceiling, $ne: [] } }
        : {}),
    };
  }

  private assertUser(apiKey: Pick<ApiKey, "user">, expectedUser: User): void {
    const user = this.unwrapUser(apiKey);
    if (user.id !== expectedUser.id) {
      throw new ForbiddenException(
        "You are not allowed to access this API key",
      );
    }
  }

  private unwrapUser(apiKey: Pick<ApiKey, "user">): User {
    if (!apiKey.user) {
      throw new ForbiddenException("API key owner is missing");
    }
    return Reference.unwrapReference(apiKey.user);
  }

  private assertUserPermissionCeiling(
    user: User,
    permissions: readonly string[],
  ): void {
    const userPermissionCatalog = new Set(
      resolveAuthCatalog(this.authOptions, "user").permissions,
    );
    const requestedUserPermissions = permissions.filter((permission) =>
      userPermissionCatalog.has(permission),
    );
    const effectivePermissions = resolveUserPermissions(this.authOptions, user);

    assertPermissionCeiling(
      requestedUserPermissions,
      effectivePermissions,
      "User API key permissions exceed owner permissions",
    );
    assertApiKeyPermissionCeiling(this.authOptions, permissions);
  }
}
