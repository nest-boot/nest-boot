import { toZodSchema } from '@nest-boot/validator';
import { z } from 'zod';

import { IssueBulkUpdateInput } from '../dtos/issue-bulk-update.input.js';

export const issueBulkActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal([
      'issueBulkArchive',
      'issueBulkUnarchive',
      'issueBulkDelete',
    ]),
  }),
  z.object({
    type: z.literal('issueBulkUpdate'),
    input: toZodSchema(IssueBulkUpdateInput).strict(),
  }),
]);
