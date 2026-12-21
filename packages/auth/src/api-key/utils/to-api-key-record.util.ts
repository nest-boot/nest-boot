import {
  API_KEY_RECORD_FIELDS,
  type ApiKeyRecord,
} from "../types/api-key-record.type.js";

/**
 * Copies only credential metadata, preserving the subtype for CASL and instanceof.
 * @template Key - Concrete credential or an existing snapshot.
 * @param apiKey - Credential from persistence or the current request.
 * @returns A detached record with independent permission and timestamp values.
 */
export function toApiKeyRecord<Key extends ApiKeyRecord>(
  apiKey: Key,
): ApiKeyRecord<Key> {
  const record = Object.create(
    Object.getPrototypeOf(apiKey),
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
