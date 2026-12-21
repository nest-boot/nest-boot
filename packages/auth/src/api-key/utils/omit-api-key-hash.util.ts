import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/**
 * Copies a credential without its stored hash or search tokens, preserving its
 * subtype for authorization and isolating grants from the managed entity.
 * @template Key - Concrete credential metadata.
 * @param apiKey - Credential from persistence or the current request.
 * @returns A detached copy with its own permissions array.
 */
export function omitApiKeyHash<Key extends ApiKeyRecord>(apiKey: Key) {
  const result = omitCredentials(apiKey, ["key", "searchableName"]);
  result.permissions = [...apiKey.permissions];
  return result;
}
