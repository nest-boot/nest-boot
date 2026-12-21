import type { User } from "../../core/entities/user.entity.js";
import type { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/** Successful authentication for a user-owned API key. */
export interface UserApiKeyValidation {
  /** Validated API-key entity. */
  apiKey: ApiKeyRecord<UserApiKeyEntity>;
  /** User represented by the key. */
  user: User;
}
