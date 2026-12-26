import { ref } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { RequestContext } from '@nest-boot/request-context';

/**
 * Returns the workspace membership acting on the request, when available.
 * @returns The actor reference or null for a credential without membership.
 */
export function getAuditActor() {
  const member = RequestContext.isActive()
    ? RequestContext.get(WorkspaceMember)
    : undefined;
  return member ? ref(member) : null;
}
