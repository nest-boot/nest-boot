import {
  type EntityData,
  EntityManager,
  type FilterObject,
  ref,
  TransactionContext,
} from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { onFullTextCreate } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { authorize } from "../../common/utils/authorize.util.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { User } from "../../core/entities/user.entity.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { ApiKey } from "../entities/api-key.entity.js";
import type { CreateApiKeyOptions } from "../interfaces/create-api-key-options.interface.js";
import type { UpdateApiKeyOptions } from "../interfaces/update-api-key-options.interface.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { generateApiKey } from "../utils/generate-api-key.util.js";
import { hashApiKey } from "../utils/hash-api-key.util.js";
import { isCurrentApiKey } from "../utils/is-current-api-key.util.js";

interface ApiKeyActorInput {
  user?: User | null;
  workspaceMember?: WorkspaceMember | null;
}

/**
 * Shared credential authorization, persistence and request-identity synchronization.
 * @internal
 */
@Injectable()
export class ApiKeyService {
  constructor(
    private readonly em: EntityManager,
    private readonly authContextService: AuthContextService,
  ) {}
  /**
   * Prepares shared credential fields without choosing an owner or authorizing persistence.
   * @param options - Configuration for this operation.
   * @param permissions - Permission names to apply.
   * @param defaultPrefix - Resolved scope default prefix.
   * @returns Plaintext API key and the credential fields to persist.
   */
  prepareCreation(
    options: CreateApiKeyOptions,
    permissions: string[],
    defaultPrefix: string,
  ) {
    this.assertExpiration(options.expiresAt);
    const prefix = options.prefix ?? defaultPrefix;
    const apiKey = generateApiKey(prefix);
    return {
      apiKey,
      data: {
        revokedAt: null,
        expiresAt: options.expiresAt ?? null,
        key: hashApiKey(apiKey),
        name: options.name,
        permissions,
        prefix,
        start: apiKey.slice(0, 8),
      },
    };
  }

  /**
   * Authorizes the created record and every caller-controlled credential field.
   * @param apiKey - Credential with its concrete owner already assigned.
   * @param input - Requested creation fields.
   */
  authorizeCreation(apiKey: ApiKeyRecord, input: CreateApiKeyOptions): void {
    authorize("write", apiKey);
    const fields = ["name", "permissions"];
    if (input.expiresAt !== undefined) {
      fields.push("expiresAt");
    }
    if (input.prefix !== undefined) {
      fields.push("prefix");
    }
    for (const field of fields) {
      authorize("write", apiKey, field);
    }
  }

  /**
   * Validates expiration for both key creation and updates.
   * @param expiresAt - Requested expiration time, or null for no expiration.
   */
  assertExpiration(expiresAt: Date | null | undefined): void {
    if (expiresAt && expiresAt <= new Date()) {
      throw new BadRequestException("API key expiration must be in the future");
    }
  }

  /**
   * Writes scalar changes without dirtying ORM snapshots or publishing an uncommitted credential.
   * @param apiKey - API key whose metadata is being accessed.
   * @param input - Requested field values for the operation.
   * @param permissions - Permission names to apply.
   * @param actor - Identity recorded as the latest management modifier.
   * @returns API key after its changes have been persisted.
   */
  async update<Key extends ApiKeyRecord>(
    apiKey: Key,
    input: UpdateApiKeyOptions,
    permissions: string[] | undefined,
    actor?: ApiKeyActorInput,
  ): Promise<Key> {
    this.assertCurrentKeyCanChange(apiKey);
    this.assertExpiration(input.expiresAt);
    const data = {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.expiresAt !== undefined && { expiresAt: input.expiresAt }),
      ...(permissions !== undefined && { permissions }),
    };
    const updated = Object.assign(new ApiKey(), apiKey, data);
    authorize("write", updated);
    for (const field of Object.keys(data)) {
      authorize("write", updated, field);
    }
    if (apiKey.revokedAt) {
      throw new BadRequestException("API key is revoked");
    }
    if (Object.keys(data).length) {
      // Native writes have no ORM snapshot, so maintain derived name tokens explicitly.
      if (input.name !== undefined) {
        updated.searchableName = onFullTextCreate<ApiKey>("name")(updated);
      }
      const lastModifiedAt = new Date();
      const resolvedActor = this.resolveActor(apiKey.ownerType, actor);
      updated.lastModifiedAt = lastModifiedAt;
      if (apiKey.ownerType === "workspace_member") {
        updated.lastModifiedByWorkspaceMember = resolvedActor.workspaceMember
          ? ref(WorkspaceMember, resolvedActor.workspaceMember)
          : null;
      } else {
        updated.lastModifiedByUser = resolvedActor.user
          ? ref(User, resolvedActor.user)
          : null;
      }
      const row = await this.updateReturningTimestamp(
        { id: apiKey.id, ownerType: apiKey.ownerType, revokedAt: null },
        {
          ...data,
          lastModifiedAt,
          ...(apiKey.ownerType === "workspace_member"
            ? {
                lastModifiedByWorkspaceMember:
                  resolvedActor.workspaceMember?.id ?? null,
              }
            : { lastModifiedByUser: resolvedActor.user?.id ?? null }),
          ...(input.name !== undefined && {
            searchableName: updated.searchableName,
          }),
        },
      );
      if (!row) {
        const persisted = await this.manager.findOne(
          ApiKey,
          { id: apiKey.id, ownerType: apiKey.ownerType },
          { refresh: true, disableIdentityMap: true },
        );
        if (persisted?.revokedAt) {
          throw new BadRequestException("API key is revoked");
        }
        throw new NotFoundException("API key not found");
      }
      updated.updatedAt = row.updatedAt;
    }
    this.publish(updated);
    return updated;
  }

  /**
   * Permanently revokes a key, publishing self-revocation only after persistence succeeds.
   * @param apiKey - Authorized credential to revoke.
   * @param actor - Identity recorded as the revoker when transitioning from active to revoked.
   * @returns Retained credential metadata with its original revocation time and actor.
   */
  async revoke<Key extends ApiKeyRecord>(
    apiKey: Key,
    actor?: ApiKeyActorInput,
  ): Promise<Key> {
    this.assertCurrentKeyCanChange(apiKey);
    authorize("write", apiKey, "revokedAt");
    if (apiKey.revokedAt) {
      this.publish(apiKey);
      return apiKey;
    }
    const revokedAt = new Date();
    const resolvedActor = this.resolveActor(apiKey.ownerType, actor);
    const actorRefs =
      apiKey.ownerType === "workspace_member"
        ? {
            revokedByWorkspaceMember: resolvedActor.workspaceMember
              ? ref(WorkspaceMember, resolvedActor.workspaceMember)
              : null,
            lastModifiedByWorkspaceMember: resolvedActor.workspaceMember
              ? ref(WorkspaceMember, resolvedActor.workspaceMember)
              : null,
          }
        : {
            revokedByUser: resolvedActor.user
              ? ref(User, resolvedActor.user)
              : null,
            lastModifiedByUser: resolvedActor.user
              ? ref(User, resolvedActor.user)
              : null,
          };
    const candidate = Object.assign(new ApiKey(), apiKey, {
      revokedAt,
      lastModifiedAt: revokedAt,
      ...actorRefs,
    });
    authorize("write", candidate);
    authorize("write", candidate, "revokedAt");
    // A conditional write preserves the first timestamp and actor under concurrent revocation.
    const current = isCurrentApiKey(apiKey);
    const row = await this.updateReturningTimestamp(
      { id: apiKey.id, ownerType: apiKey.ownerType, revokedAt: null },
      {
        revokedAt,
        lastModifiedAt: revokedAt,
        ...(apiKey.ownerType === "workspace_member"
          ? {
              revokedByWorkspaceMember:
                resolvedActor.workspaceMember?.id ?? null,
              lastModifiedByWorkspaceMember:
                resolvedActor.workspaceMember?.id ?? null,
            }
          : {
              revokedByUser: resolvedActor.user?.id ?? null,
              lastModifiedByUser: resolvedActor.user?.id ?? null,
            }),
        ...(current && { lastUsedAt: revokedAt }),
      },
    );
    if (row) {
      candidate.updatedAt = row.updatedAt;
      if (current) {
        candidate.lastUsedAt = revokedAt;
      }
    } else {
      const persisted = await this.manager.findOne(
        ApiKey,
        { id: apiKey.id, ownerType: apiKey.ownerType },
        { refresh: true, disableIdentityMap: true },
      );
      if (!persisted?.revokedAt) {
        throw new NotFoundException("API key not found");
      }
      candidate.revokedAt = persisted.revokedAt;
      candidate.revokedByUser = persisted.revokedByUser ?? null;
      candidate.revokedByWorkspaceMember =
        persisted.revokedByWorkspaceMember ?? null;
      (candidate as ApiKey).lastModifiedAt = persisted.lastModifiedAt ?? null;
      candidate.lastModifiedByUser = persisted.lastModifiedByUser ?? null;
      candidate.lastModifiedByWorkspaceMember =
        persisted.lastModifiedByWorkspaceMember ?? null;
      candidate.updatedAt = persisted.updatedAt;
      candidate.lastUsedAt = persisted.lastUsedAt;
    }
    this.publish(candidate);
    return candidate;
  }

  private resolveActor(
    ownerType: ApiKeyRecord["ownerType"],
    actor?: ApiKeyActorInput,
  ): Required<ApiKeyActorInput> {
    if (ownerType === "workspace_member") {
      const workspaceMember =
        actor?.workspaceMember !== undefined
          ? actor.workspaceMember
          : (RequestContext.get(WorkspaceMember) ?? null);
      return { user: null, workspaceMember };
    }
    const user =
      actor?.user !== undefined
        ? actor.user
        : (RequestContext.get(User) ?? null);
    return { user, workspaceMember: null };
  }

  private async updateReturningTimestamp(
    where: FilterObject<ApiKey>,
    data: EntityData<ApiKey>,
  ) {
    const em = this.manager as SqlEntityManager;
    const condition = await em.applyFilters(ApiKey, where, {}, "update");
    const row = await em
      .createQueryBuilder(ApiKey)
      .update(data)
      .where((condition ?? where) as FilterObject<ApiKey>)
      .returning("updatedAt")
      .execute<{ updatedAt: Date | string } | undefined>("get");
    return row && { updatedAt: new Date(row.updatedAt) };
  }

  private get manager(): EntityManager {
    return (
      TransactionContext.getEntityManager(this.em.name) ??
      (RequestContext.isActive()
        ? RequestContext.get(EntityManager)
        : undefined) ??
      this.em
    );
  }

  private publish(apiKey: ApiKeyRecord): void {
    if (!isCurrentApiKey(apiKey)) {
      return;
    }
    if (
      apiKey.revokedAt ||
      (apiKey.expiresAt && apiKey.expiresAt <= new Date())
    ) {
      this.authContextService.clear();
    } else {
      const identity = omitCredentials(apiKey, ["key"]);
      identity.permissions = [...apiKey.permissions];
      this.authContextService.update({ apiKey: identity });
    }
  }

  private assertCurrentKeyCanChange(apiKey: ApiKeyRecord): void {
    if (isCurrentApiKey(apiKey) && this.manager.isInTransaction()) {
      throw new BadRequestException(
        "Change the current API key outside an active transaction",
      );
    }
  }
}
