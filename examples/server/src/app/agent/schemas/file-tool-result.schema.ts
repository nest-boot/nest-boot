import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

export const fileToolResultSchema = z.object({
  id: uuidIdSchema,
  filename: z.string(),
  alt: z.string().nullish(),
  mimeType: z.string(),
  size: z.number(),
  isUsed: z.boolean(),
});
