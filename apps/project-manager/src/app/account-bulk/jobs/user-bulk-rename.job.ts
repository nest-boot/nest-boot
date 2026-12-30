import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';
import { toZodSchema } from '@nest-boot/validator';
import { z } from 'zod';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';

import { UserBulkRenameInput } from '../dtos/user-bulk-rename.input.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class UserBulkRenameJob extends BaseJob {
  readonly payloadSchema = z.strictObject({
    items: z.array(toZodSchema(UserBulkRenameInput).strict()).min(1).max(100),
  });
}
