import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";

/**
 * Validates the identity bound to a self-service operation.
 * @param member - Value used for this operation.
 */
export function assertCurrentWorkspaceMember(
  member: WorkspaceMember | null | undefined,
): void {
  const authWorkspaceMember = RequestContext.isActive()
    ? RequestContext.get(WorkspaceMember)
    : undefined;

  if (
    !member ||
    !authWorkspaceMember ||
    String(authWorkspaceMember.id) !== String(member.id)
  ) {
    throw new ForbiddenException(
      "The operation belongs to another workspace member",
    );
  }
}
