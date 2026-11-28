import { Workspace } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

/**
 * Resolves the authenticated workspace for the current tool invocation.
 * @returns The workspace selected by the request.
 */
export function getAgentWorkspace(): Workspace {
  return requireWorkspace(RequestContext.get(Workspace) ?? null);
}
