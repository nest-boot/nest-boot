import { toZodSchema } from '@nest-boot/validator';
import { z } from 'zod';

import { ProjectBulkUpdateInput } from '../dtos/project-bulk-update.input.js';

export const projectBulkActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal([
      'projectBulkArchive',
      'projectBulkUnarchive',
      'projectBulkDelete',
    ]),
  }),
  z.object({
    type: z.literal('projectBulkUpdate'),
    input: toZodSchema(ProjectBulkUpdateInput).strict(),
  }),
]);
