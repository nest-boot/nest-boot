import type { ForkOptions } from '@mikro-orm/core';
import { RequestContext } from '@nest-boot/request-context';

/**
 * Establishes a fail-closed anonymous PostgreSQL RLS session context before
 * `AuthMiddleware` resolves the authenticated user and workspace selectors.
 * @returns Initial database role and scope variables for HTTP requests.
 */
export function createSessionContext(): ForkOptions['session'] {
  if (RequestContext.current().type !== 'http') {
    return undefined;
  }

  return {
    role: 'anonymous',
    variables: {
      'app.auth.user.id': '',
      'app.auth.workspace_member.id': '',
      'app.auth.workspace.id': '',
      'app.selected.workspace.id': '',
    },
  };
}
