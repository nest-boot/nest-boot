import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { getCurrentApiKey } from "./get-current-api-key.util.js";
/**
 * Whether a credential authenticates this request.
 * @param apiKey - Credential identifying the current request.
 * @returns Whether both the scope and identifier match the current API key.
 */
export function isCurrentApiKey(
  apiKey: Pick<ApiKeyRecord, "id" | "kind">,
): boolean {
  const current = getCurrentApiKey();
  return (
    current !== null && current.id === apiKey.id && current.kind === apiKey.kind
  );
}
