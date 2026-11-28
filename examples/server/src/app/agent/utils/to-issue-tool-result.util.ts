import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

export const issueToolResultSchema = z.object({
  id: bigintIdSchema,
  identifier: z.string(),
  title: z.string(),
  priority: z.number(),
  number: z.number().int(),
  position: z.string(),
  stateId: bigintIdSchema,
  projectId: bigintIdSchema.nullable(),
  assigneeId: bigintIdSchema.nullable(),
  dueDate: z.iso.date().nullable(),
  archivedAt: z.iso.datetime().nullable(),
  deletedAt: z.iso.datetime().nullable(),
});

/**
 * Returns the issue fields used by workspace tools.
 * @param issue - An issue loaded by the issue service.
 * @returns A serializable issue summary.
 */
export function toIssueToolResult(
  issue: Issue,
): z.output<typeof issueToolResultSchema> {
  return {
    id: issue.id,
    identifier: `#${issue.number}`,
    title: issue.title,
    priority: issue.priority,
    number: issue.number,
    position: issue.position,
    stateId: issue.state.getEntity().id,
    projectId: issue.project?.id ?? null,
    assigneeId: issue.assignee?.id ?? null,
    dueDate: issue.dueDate,
    archivedAt: issue.archivedAt?.toISOString() ?? null,
    deletedAt: issue.deletedAt?.toISOString() ?? null,
  };
}
