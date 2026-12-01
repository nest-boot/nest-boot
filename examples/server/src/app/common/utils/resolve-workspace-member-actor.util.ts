import type { Ref } from '@mikro-orm/core';
import {
  can,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';

/**
 * Resolves a workspace-member actor reference within the active workspace scope
 * while enforcing CASL read authorization.
 * @param actor - Nullable workspace-member reference from the entity.
 * @param workspace - Active authenticated workspace.
 * @param member - Active authenticated workspace member.
 * @returns The authorized workspace member, or `null` when absent or unauthorized.
 */
export async function resolveWorkspaceMemberActor(
  actor: Ref<WorkspaceMember> | null,
  workspace: Workspace | null,
  member: WorkspaceMember | null,
): Promise<WorkspaceMember | null> {
  if (!actor || !workspace) {
    return null;
  }
  if (actor.id === member?.id) {
    return member;
  }
  if (!can('read', WorkspaceMember)) {
    return null;
  }
  const target = await actor.load({ dataloader: true });
  return target?.workspaceId === workspace.id && can('read', target)
    ? target
    : null;
}
