import { z } from 'zod';

import { fileIdSchema } from '@/app/file/schemas/file-id.schema.js';

export const fileToolResultSchema = z.object({
  id: fileIdSchema,
  filename: z.string(),
  alt: z.string().nullish(),
  mimeType: z.string(),
  size: z.number(),
  isUsed: z.boolean(),
});
