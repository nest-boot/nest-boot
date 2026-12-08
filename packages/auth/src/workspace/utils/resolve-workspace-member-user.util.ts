import { type EntityManager, Reference } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { User } from "../../core/entities/user.entity.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

/**
 * Resolves a member's user with workspace authorization and request RLS.
 * @param em - Entity manager used for persistence.
 * @param member - Workspace membership whose user is being resolved.
 * @returns User associated with the membership, or null for a service account or hidden row.
 */
export async function resolveWorkspaceMemberUser(
  em: EntityManager,
  member: WorkspaceMember,
): Promise<User | null> {
  if (member.type === "SERVICE_ACCOUNT") {
    return null;
  }
  const workspace = Reference.unwrapReference(member.workspace);
  const actor = RequestContext.isActive() ? RequestContext.get(User) : null;
  const actorId = actor?.id;
  const ownWorkspaceMember =
    !getCurrentApiKey() && actorId !== undefined && member.user?.id === actorId;
  if (!ownWorkspaceMember) {
    assertCurrentWorkspace(workspace);
    authorize("read", User);
  }
  const current = await em.findOne(
    WorkspaceMember,
    {
      id: member.id,
      workspace,
      ...(ownWorkspaceMember ? { user: actorId } : {}),
    },
    { refresh: true },
  );
  if (!current?.user?.id) {
    return null;
  }
  const user = await em.findOne(
    User,
    { id: current.user.id },
    { refresh: true },
  );
  if (user && !ownWorkspaceMember) {
    authorize("read", user);
  }
  return user;
}
