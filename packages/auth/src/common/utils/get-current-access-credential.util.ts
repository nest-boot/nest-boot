import { RequestContext } from "@nest-boot/request-context";

import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { OAUTH_GRANT } from "../../oauth-provider/constants/oauth-provider.constants.js";
import type { OAuthGrant } from "../../oauth-provider/interfaces/oauth-grant.interface.js";

/**
 * Reads the verified credential from the current request without exposing the token.
 * @returns The OAuth grant or API key, or null for session and anonymous requests.
 */
export function getCurrentAccessCredential(): OAuthGrant | ApiKeyRecord | null {
  return RequestContext.isActive()
    ? (RequestContext.get<OAuthGrant>(OAUTH_GRANT) ?? getCurrentApiKey())
    : null;
}
