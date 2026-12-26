import { User } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import { ForbiddenException } from '@nestjs/common';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

/**
 * Resolves the private memory owner within the selected workspace.
 * @returns The workspace and the authenticated user's memory key.
 */
export function getAgentMemoryOwner() {
  const { id: workspace } = getAgentWorkspace();
  const user = RequestContext.get(User);
  if (!user) {
    throw new ForbiddenException('An authenticated user is required');
  }
  return { workspace, ownerKey: `user:${user.id}` };
}
