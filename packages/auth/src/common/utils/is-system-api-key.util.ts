import type { SystemApiKey } from "../../api-key/entities/system-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import type { OAuthGrant } from "../../oauth-provider/interfaces/oauth-grant.interface.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";

/**
 * @param credential - Verified request credential.
 * @returns Whether the current API key belongs to a system account.
 */
export function isSystemApiKey(
  credential: OAuthGrant | ApiKeyRecord | null,
): credential is ApiKeyRecord<SystemApiKey> {
  return !isOAuthGrant(credential) && credential?.kind === "system_account";
}
