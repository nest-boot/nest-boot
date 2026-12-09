import { ApiKey, type ApiKeyRecord, User } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';
import { ForbiddenException } from '@nestjs/common';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

/**
 * Resolves the private memory owner within the selected workspace.
 * @returns The workspace and its user or API key owner.
 */
export function getAgentMemoryOwner() {
  const { id: workspace } = getAgentWorkspace();
  const key = RequestContext.get<ApiKeyRecord>(ApiKey);
  const user = RequestContext.get(User);
  const ownerKey = key ? `api-key:${key.id}` : user ? `user:${user.id}` : null;
  if (!ownerKey) {
    throw new ForbiddenException(
      'An authenticated assistant owner is required',
    );
  }
  return { workspace, ownerKey };
}
