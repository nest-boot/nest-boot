import type { HasWorkspace, Workspace } from '@nest-boot/auth';
import { ForbiddenException } from '@nestjs/common';

/**
 * Requires a workspace scope established by Auth.
 * @param workspace - The authenticated workspace, if present.
 * @param owner - Optional resource whose relations are being read.
 * @returns The verified workspace.
 */
export function requireWorkspace(
  workspace: Workspace | null,
  owner?: HasWorkspace,
): Workspace {
  if (!workspace) {
    throw new ForbiddenException('An authenticated workspace is required');
  }
  if (owner && owner.workspace.id !== workspace.id) {
    throw new ForbiddenException('Resource belongs to another workspace');
  }
  return workspace;
}
