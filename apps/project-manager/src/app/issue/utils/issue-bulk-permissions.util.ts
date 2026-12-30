import { type JobPermission } from '@nest-boot/auth';
import type { z } from 'zod';

import type { BulkData } from '@/app/common/schemas/bulk-data.schema.js';
import { hasLabelAssignmentFilter } from '@/app/common/utils/has-label-assignment-filter.util.js';
import { hasRelationFilter } from '@/app/common/utils/has-relation-filter.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';

import { Cycle } from '../entities/cycle.entity.js';
import { Issue } from '../entities/issue.entity.js';
import type { issueBulkInputSchema } from '../schemas/issue-bulk-action.schema.js';

/**
 * @param action - Operation submitted by this job.
 * @returns The grants required by the effective selection and input.
 */
export function issueBulkPermissions(
  action: 'archive' | 'unarchive' | 'delete' | 'update',
) {
  return ({
    filter,
    query,
    input,
  }: BulkData & {
    input?: z.output<typeof issueBulkInputSchema>;
  }): JobPermission[] => {
    const permissions: JobPermission[] = [
      [Issue, 'read'],
      [Issue, action === 'delete' ? 'delete' : 'update'],
    ];
    if (
      hasLabelAssignmentFilter(filter, query) ||
      input?.labelIdsToAdd?.length ||
      input?.labelIdsToRemove?.length
    ) {
      permissions.push([IssueLabel, 'read']);
    }
    if (
      hasRelationFilter(filter, query, 'cycle', 'cycle_id') ||
      input?.cycleId !== undefined
    ) {
      permissions.push([Cycle, 'read']);
    }
    return permissions;
  };
}
