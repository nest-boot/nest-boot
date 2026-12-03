import type { Workspace } from "@nest-boot/auth";
import { ForbiddenException } from "@nestjs/common";

/**
 * Requires a workspace scope established by Auth.
 * @param workspace - The authenticated workspace, if present.
 * @returns The verified workspace.
 */
export function requireWorkspace(workspace: Workspace | null): Workspace {
  if (!workspace) {
    throw new ForbiddenException("An authenticated workspace is required");
  }
  return workspace;
}
