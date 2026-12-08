import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { IssueRelationType } from '@/app/issue/enums/issue-relation-type.enum.js';

export const issueRelationToolResultSchema = z.object({
  id: uuidIdSchema,
  type: z.enum(IssueRelationType),
  issueId: uuidIdSchema,
  relatedIssueId: uuidIdSchema,
});
