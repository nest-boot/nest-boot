import type { Workspace } from "@nest-boot/auth";
import { ForbiddenException } from "@nestjs/common";

/**
 * Requires a workspace scope established by Auth, optionally matching a target workspace.
 * @param workspace - The authenticated workspace, if present.
 * @param target - Optional parent workspace being accessed.
 * @returns The verified workspace.
 */
export function requireWorkspace(
  workspace: Workspace | null,
  target?: Workspace,
): Workspace {
  if (!workspace) {
    throw new ForbiddenException("An authenticated workspace is required");
  }
  if (target && String(target.id) !== String(workspace.id)) {
    throw new ForbiddenException("The operation belongs to another workspace");
  }
  return workspace;
}
