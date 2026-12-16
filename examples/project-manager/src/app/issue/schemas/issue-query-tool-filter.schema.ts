import { z } from 'zod';

import { prioritySchema } from '@/app/common/schemas/priority.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

export const issueQueryToolFilterSchema = z.strictObject({
  query: z.string().trim().min(1).max(240).optional(),
  number: z.number().int().min(1).max(2_147_483_647).optional(),
  statusId: uuidIdSchema.optional(),
  statusType: z.enum(IssueStatusType).optional(),
  assigneeId: uuidIdSchema.nullable().optional(),
  projectId: uuidIdSchema.nullable().optional(),
  parentId: uuidIdSchema.nullable().optional(),
  labelId: uuidIdSchema.nullable().optional(),
  createdById: uuidIdSchema.optional(),
  priority: prioritySchema.nullish(),
  estimate: z.number().int().min(1).max(100).nullable().optional(),
  includeArchived: z.boolean().default(false),
  includeTrashed: z.boolean().default(false),
});
