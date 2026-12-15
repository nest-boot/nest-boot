import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import type { OAuthGrant } from "../interfaces/oauth-grant.interface.js";

/**
 * Distinguishes an OAuth delegation from an API key or session.
 * @param credential - Verified credential from the current request.
 * @returns Whether the credential is a workspace OAuth grant.
 */
export function isOAuthGrant(
  credential: OAuthGrant | ApiKeyRecord | null,
): credential is OAuthGrant {
  return credential !== null && "clientId" in credential;
}
