import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

export const commentToolResultSchema = z.object({
  id: uuidIdSchema,
  body: z.string(),
});
