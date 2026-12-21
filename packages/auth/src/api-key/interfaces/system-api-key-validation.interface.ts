import type { SystemAccount } from "../entities/system-account.entity.js";
import type { SystemApiKey } from "../entities/system-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/** Successfully authenticated independent system credential. */
export interface SystemApiKeyValidation {
  apiKey: ApiKeyRecord<SystemApiKey>;
  systemAccount: SystemAccount;
}
