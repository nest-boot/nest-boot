import { type JobPermission, WorkspaceMember } from '@nest-boot/auth';
import type { z } from 'zod';

import type { BulkData } from '@/app/common/schemas/bulk-data.schema.js';
import { hasLabelAssignmentFilter } from '@/app/common/utils/has-label-assignment-filter.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { ProjectLabel } from '@/app/project-label/entities/project-label.entity.js';

import { Project } from '../entities/project.entity.js';
import type { projectBulkInputSchema } from '../schemas/project-bulk-action.schema.js';

/**
 * @param action - Operation submitted by this job.
 * @returns The grants required by the effective selection and input.
 */
export function projectBulkPermissions(
  action: 'archive' | 'unarchive' | 'delete' | 'update',
) {
  return ({
    filter,
    query,
    input,
  }: BulkData & {
    input?: z.output<typeof projectBulkInputSchema>;
  }): JobPermission[] => {
    const permissions: JobPermission[] = [
      [Project, 'read'],
      [Project, action === 'delete' ? 'delete' : 'update'],
    ];
    if (
      hasLabelAssignmentFilter(filter, query) ||
      input?.labelIdsToAdd?.length ||
      input?.labelIdsToRemove?.length
    ) {
      permissions.push([ProjectLabel, 'read']);
    }
    if (action === 'unarchive') {
      permissions.push([Project, 'delete']);
    }
    if (action !== 'update') {
      permissions.push([Issue, 'update', 'optional']);
    }
    if (
      input?.leaderId !== undefined ||
      input?.memberIdsToAdd?.length ||
      input?.memberIdsToRemove?.length
    ) {
      permissions.push([WorkspaceMember, 'read']);
    }
    return permissions;
  };
}
