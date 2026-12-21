import { RequestContext } from "@nest-boot/request-context";

import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { isWorkspaceCredential } from "../../common/utils/is-workspace-credential.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

/**
 * Resolves active membership matching both the selected workspace and credential owner.
 * @returns Authenticated member after checking its type and user association, or null.
 * @internal
 */
export function resolveRequestWorkspaceMember(): WorkspaceMember | null {
  if (!RequestContext.isActive()) {
    return null;
  }
  const member = RequestContext.get(WorkspaceMember);
  const workspace = RequestContext.get<Workspace | null>(SELECTED_WORKSPACE);
  if (
    !workspace ||
    member?.status !== "ACTIVE" ||
    member.workspace?.id !== workspace.id
  ) {
    return null;
  }

  const credential = getCurrentAccessCredential();
  if (isWorkspaceCredential(credential)) {
    const memberId = isOAuthGrant(credential)
      ? credential.memberId
      : credential.member?.id;
    return member.id === memberId ? member : null;
  }

  const user = RequestContext.get(User);
  return user && member.user?.id === user.id ? member : null;
}
