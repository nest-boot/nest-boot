import { z } from 'zod';

import { LabelGroupType } from '@/app/common/enums/label-group-type.enum.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

export const projectLabelToolResultSchema = z.object({
  id: uuidIdSchema,
  name: z.string(),
  color: z.string(),
  isGroup: z.boolean().optional(),
  groupType: z.enum(LabelGroupType).nullish(),
  parent: z.object({ id: uuidIdSchema }).nullish(),
  description: z.string().nullish(),
});
