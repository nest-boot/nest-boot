import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';

export const commentToolResultSchema = z.object({
  id: bigintIdSchema,
  body: z.string(),
});
