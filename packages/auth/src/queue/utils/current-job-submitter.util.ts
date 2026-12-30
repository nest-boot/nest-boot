import type { JobHeaders } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";

import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { isSystemApiKey } from "../../common/utils/is-system-api-key.util.js";
import { isWorkspaceCredential } from "../../common/utils/is-workspace-credential.util.js";
import { User } from "../../core/entities/user.entity.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";

/** @returns Verified identity and credential references, independent of resource permissions. */
export function currentJobSubmitter(): JobHeaders | undefined {
  const workspace = RequestContext.get(Workspace);
  const member = RequestContext.get(WorkspaceMember);
  const credential = getCurrentAccessCredential();
  if (isSystemApiKey(credential)) {
    return {
      "auth-system-account-id": credential.systemAccount.id,
      "auth-api-key-id": credential.id,
      ...(workspace && { "auth-workspace-id": workspace.id }),
    };
  }
  const user = RequestContext.get(User);
  if (isWorkspaceCredential(credential) ? !member : !user) {
    return undefined;
  }
  if (!!workspace !== !!member) {
    return undefined;
  }
  return {
    ...(user && { "auth-user-id": user.id }),
    ...(workspace &&
      member && {
        "auth-workspace-id": workspace.id,
        "auth-workspace-member-id": member.id,
      }),
    ...(isOAuthGrant(credential)
      ? { "auth-oauth-access-token-id": credential.accessTokenId }
      : credential
        ? { "auth-api-key-id": credential.id }
        : {}),
  };
}
