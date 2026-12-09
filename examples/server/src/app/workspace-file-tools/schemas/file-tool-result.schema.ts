import { FileStatus } from '@nest-boot/file';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

export const fileToolResultSchema = z.object({
  id: uuidIdSchema,
  filename: z.string(),
  alt: z.string().nullish(),
  status: z.enum(FileStatus),
  mimeType: z.string().nullable(),
  size: z.number().nullable(),
  isUsed: z.boolean(),
});
