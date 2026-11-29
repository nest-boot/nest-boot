import { type AuthContext } from '@nest-boot/auth';
import { ConflictException } from '@nestjs/common';

import type { Issue } from '@/app/issue/entities/issue.entity.js';
import type { Project } from '@/app/project/entities/project.entity.js';

import { getAuditActor } from './get-audit-actor.util.js';

/**
 * Applies the same lifecycle and audit rules as ordinary resource edits.
 * @param owner - Issue or project receiving the custom field patch.
 * @param authContext - Current authenticated identity.
 */
export function prepareCustomFieldUpdate(
  owner: Issue | Project,
  authContext: AuthContext,
) {
  if (owner.archivedAt || owner.deletedAt) {
    throw new ConflictException('Restore this resource before editing it');
  }
  owner.updatedBy = getAuditActor(authContext);
}
