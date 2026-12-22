import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import type { Workspace } from "../../workspace/entities/workspace.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";

/**
 * Validates the identity bound to a self-service operation.
 * @param workspace - Value used for this operation.
 */
export function assertCurrentWorkspace(workspace: Pick<Workspace, "id">): void {
  const selectedWorkspace = RequestContext.isActive()
    ? RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)
    : undefined;

  if (
    !selectedWorkspace ||
    String(selectedWorkspace.id) !== String(workspace.id)
  ) {
    throw new ForbiddenException("The operation belongs to another workspace");
  }
}
