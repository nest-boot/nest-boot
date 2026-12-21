import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../../api-key/types/api-key-record.type.js";
import type { OAuthGrant } from "../../oauth-provider/interfaces/oauth-grant.interface.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";

/**
 * @param credential - Verified credential for the current request.
 * @returns Whether the request is limited to a workspace membership.
 */
export function isWorkspaceCredential(
  credential: OAuthGrant | ApiKeyRecord | null,
): credential is OAuthGrant | ApiKeyRecord<WorkspaceApiKeyEntity> {
  return (
    isOAuthGrant(credential) || credential instanceof WorkspaceApiKeyEntity
  );
}
