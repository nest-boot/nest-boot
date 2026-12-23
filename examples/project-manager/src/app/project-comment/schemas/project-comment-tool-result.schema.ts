import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

export const projectCommentToolResultSchema = z.object({
  id: uuidIdSchema,
  body: z.string(),
  hasChildren: z.boolean(),
  parent: z.object({ id: uuidIdSchema }).nullable(),
});
