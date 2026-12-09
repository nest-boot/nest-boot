import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import type { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

export const issueStatusToolResultSchema = z.object({
  id: uuidIdSchema,
  name: z.string(),
  type: z.enum(IssueStatusType),
  color: z.string(),
  description: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  archivedAt: z.iso.datetime().nullable(),
});

/**
 * Serializes workflow metadata for the Agent.
 * @param status - The issue status loaded in the current workspace.
 * @returns The status fields and ISO timestamps used by Agent tools.
 */
export function toIssueStatusToolResult(status: IssueStatus) {
  return {
    id: status.id,
    name: status.name,
    type: status.type,
    color: status.color,
    description: status.description,
    createdAt: status.createdAt.toISOString(),
    updatedAt: status.updatedAt.toISOString(),
    archivedAt: status.archivedAt?.toISOString() ?? null,
  };
}
