import { z } from 'zod';

import { bigintIdSchema } from '@/app/common/schemas/bigint-id.schema.js';

export const issueLabelToolResultSchema = z.object({
  id: bigintIdSchema,
  name: z.string(),
  color: z.string(),
  description: z.string().nullish(),
});
