import { calendarDateSchema } from '@nest-boot/graphql';
import { z } from 'zod';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import type { Issue } from '../entities/issue.entity.js';

export const issueToolResultSchema = z.object({
  id: uuidIdSchema,
  identifier: z.string(),
  title: z.string(),
  priority: prioritySchema.nullable(),
  estimate: z.number().int().nullable(),
  number: z.number().int(),
  position: z.string(),
  subIssuePosition: z.string().nullable(),
  statusId: uuidIdSchema,
  projectId: uuidIdSchema.nullable(),
  parentId: uuidIdSchema.nullable(),
  assigneeId: uuidIdSchema.nullable(),
  dueDate: calendarDateSchema.nullable(),
  startedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  canceledAt: z.iso.datetime().nullable(),
  archivedAt: z.iso.datetime().nullable(),
  trashedAt: z.iso.datetime().nullable(),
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
    estimate: issue.estimate,
    number: issue.number,
    position: issue.position,
    subIssuePosition: issue.subIssuePosition,
    statusId: issue.status.getEntity().id,
    projectId: issue.project?.id ?? null,
    parentId: issue.parent?.id ?? null,
    assigneeId: issue.assignee?.id ?? null,
    dueDate: issue.dueDate,
    startedAt: issue.startedAt?.toISOString() ?? null,
    completedAt: issue.completedAt?.toISOString() ?? null,
    canceledAt: issue.canceledAt?.toISOString() ?? null,
    archivedAt: issue.archivedAt?.toISOString() ?? null,
    trashedAt: issue.trashedAt?.toISOString() ?? null,
  };
}
