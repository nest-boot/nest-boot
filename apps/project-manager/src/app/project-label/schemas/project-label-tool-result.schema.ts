import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

export const projectLabelToolResultSchema = z.object({
  id: uuidIdSchema,
  name: z.string(),
  color: z.string(),
  description: z.string().nullish(),
});
