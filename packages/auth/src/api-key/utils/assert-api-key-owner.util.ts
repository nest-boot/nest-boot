import type { ApiKeyOwnerMap } from "../interfaces/api-key-owner-map.interface.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import type { OwnedApiKey } from "../types/owned-api-key.type.js";

/**
 * Narrows a persisted credential to its validated polymorphic owner.
 * @param key - Native credential loaded from the shared table.
 * @param kind - Expected owning identity kind.
 * @internal
 */
export function assertApiKeyOwner<Kind extends keyof ApiKeyOwnerMap>(
  key: ApiKeyRecord,
  kind: Kind,
): asserts key is OwnedApiKey<Kind> {
  if (key.ownerType !== kind) {
    throw new Error("Invalid API-key owner");
  }
}
