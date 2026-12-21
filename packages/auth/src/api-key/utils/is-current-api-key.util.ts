import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { getCurrentApiKey } from "./get-current-api-key.util.js";
/**
 * Whether a credential authenticates this request.
 * @param apiKey - Credential identifying the current request.
 * @returns Result of the requested operation.
 */
export function isCurrentApiKey(apiKey: ApiKeyRecord): boolean {
  const current = getCurrentApiKey();
  return (
    current !== null &&
    current.id === apiKey.id &&
    current.constructor === apiKey.constructor
  );
}
