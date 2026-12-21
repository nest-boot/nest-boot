import type { ApiKeyObject } from "../dtos/api-key.object.js";
import { SystemApiKey } from "../dtos/system-api-key.object.js";
import { UserApiKey } from "../dtos/user-api-key.object.js";
import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { SystemApiKeyEntity } from "../entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/**
 * Copies credential metadata into an ordinary DTO without hashes or ORM state.
 * @param entity - Persisted credential or existing DTO to snapshot.
 * @returns Owner-specific credential-free DTO.
 */
export function toApiKeyView(
  entity: ApiKeyRecord<UserApiKeyEntity> | UserApiKey,
): UserApiKey;

export function toApiKeyView(
  entity: ApiKeyRecord<WorkspaceApiKeyEntity> | WorkspaceApiKey,
): WorkspaceApiKey;

export function toApiKeyView(
  entity: ApiKeyRecord<SystemApiKeyEntity> | SystemApiKey,
): SystemApiKey;

export function toApiKeyView(
  entity: ApiKeyRecord | ApiKeyObject,
): UserApiKey | WorkspaceApiKey | SystemApiKey;

export function toApiKeyView(
  entity: ApiKeyRecord | ApiKeyObject,
): UserApiKey | WorkspaceApiKey | SystemApiKey {
  if (entity instanceof UserApiKeyEntity || entity instanceof UserApiKey) {
    return new UserApiKey(entity);
  }
  if (
    entity instanceof WorkspaceApiKeyEntity ||
    entity instanceof WorkspaceApiKey
  ) {
    return new WorkspaceApiKey(entity);
  }
  if (entity instanceof SystemApiKeyEntity || entity instanceof SystemApiKey) {
    return new SystemApiKey(entity);
  }
  throw new Error("Unexpected API key subtype");
}
