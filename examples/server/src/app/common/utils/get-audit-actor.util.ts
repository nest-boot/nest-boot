import { ref } from '@mikro-orm/core';
import type { AuthContext } from '@nest-boot/auth';

/**
 * Returns the workspace membership acting on the request, when available.
 * @param auth - The current authentication context.
 * @returns The actor reference or null for a credential without membership.
 */
export function getAuditActor(auth: AuthContext) {
  const member = auth.member;
  return member ? ref(member) : null;
}
