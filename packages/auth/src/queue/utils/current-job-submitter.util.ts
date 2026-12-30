import type { JobHeaders } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";

import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { User } from "../../core/entities/user.entity.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";

/** @returns The current membership and credential references, if available. */
export function currentJobSubmitter(): JobHeaders | undefined {
  const workspace = RequestContext.get(Workspace);
  const member = RequestContext.get(WorkspaceMember);
  if (!workspace || !member) {
    return undefined;
  }
  const credential = getCurrentAccessCredential();
  const user = RequestContext.get(User);
  return {
    ...(user && { "auth-user-id": user.id }),
    "auth-workspace-id": workspace.id,
    "auth-workspace-member-id": member.id,
    ...(isOAuthGrant(credential)
      ? { "auth-oauth-access-token-id": credential.accessTokenId }
      : credential
        ? { "auth-api-key-id": credential.id }
        : {}),
  };
}
