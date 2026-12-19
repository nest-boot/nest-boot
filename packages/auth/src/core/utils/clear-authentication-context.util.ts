import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { invalidateRequestPermissions } from "../../common/utils/invalidate-request-permissions.util.js";
import { OAUTH_GRANT } from "../../oauth-provider/constants/oauth-provider.constants.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { setAuthSession } from "./set-auth-session.util.js";

/**
 * Clears a rejected identity, including at the non-Nest Better Auth adapter boundary.
 * @param em - Current request manager.
 */
export function clearAuthenticationContext(em?: EntityManager): void {
  if (!RequestContext.isActive()) {
    return;
  }
  RequestContext.delete(OAUTH_GRANT);
  RequestContext.delete(User);
  RequestContext.delete(Session);
  RequestContext.delete(ApiKey);
  RequestContext.delete(Workspace);
  RequestContext.delete(WorkspaceMember);
  invalidateRequestPermissions();
  // Revocation removes the prepared ability so authorization checks fail closed.
  RequestContext.delete(AuthAbility);

  em ??= RequestContext.get(EntityManager);
  if (em?.getSessionContext()) {
    setAuthSession(em, {
      role: "anonymous",
      variables: {
        "app.auth.user.id": "",
        "app.auth.workspace.id": "",
        "app.auth.workspace_member.id": "",
        "app.selected.workspace.id":
          RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.id ?? "",
      },
    });
  }
}
