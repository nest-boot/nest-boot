import type { ApiKeyMetadata } from "../types/api-key-metadata.type.js";
import {
  API_KEY_RECORD_FIELDS,
  type ApiKeyRecord,
} from "../types/api-key-record.type.js";
import { getApiKeyEntity } from "./get-api-key-entity.util.js";

/**
 * Copies only credential metadata, restoring the subtype for CASL and relation getters.
 * @template Key - Concrete credential or an existing snapshot.
 * @param apiKey - Credential from persistence or the current request.
 * @returns A detached record with independent permission and timestamp values.
 */
export function toApiKeyRecord<Key extends ApiKeyMetadata>(
  apiKey: Key,
): ApiKeyRecord<Key> {
  const record = Object.create(
    getApiKeyEntity(apiKey.kind).prototype,
  ) as ApiKeyRecord<Key>;
  for (const field of API_KEY_RECORD_FIELDS) {
    const value = apiKey[field];
    if (value !== undefined) {
      Reflect.set(
        record,
        field,
        Array.isArray(value)
          ? [...value]
          : value instanceof Date
            ? new Date(value)
            : value,
      );
    }
  }
  return record;
}
