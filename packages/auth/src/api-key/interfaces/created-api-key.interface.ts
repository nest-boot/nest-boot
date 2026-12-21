import type { ApiKey } from "../entities/api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/** API-key creation result. The plaintext key is returned only once. */
export interface CreatedApiKey<T extends ApiKey = ApiKey> {
  /** Created credential metadata without its hash. */
  entity: ApiKeyRecord<T>;
  /** Plaintext API key. */
  apiKey: string;
}
