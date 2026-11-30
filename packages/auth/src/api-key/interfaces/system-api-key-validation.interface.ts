import type { SystemAccount } from "../entities/system-account.entity.js";
import type { OwnedApiKey } from "../types/owned-api-key.type.js";

/** Successfully authenticated independent system credential. */
export interface SystemApiKeyValidation {
  apiKey: OwnedApiKey<"system_account">;
  ownerType: "system_account";
  systemAccount: SystemAccount;
}
