import { UserBanInput } from '@nest-boot/auth';
import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';
import { toZodSchema } from '@nest-boot/validator';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkPayloadSchema } from '@/app/common/schemas/bulk-payload.schema.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class UserBulkBanJob extends BaseJob {
  readonly payloadSchema = bulkPayloadSchema.extend({
    input: toZodSchema(UserBanInput).strict().optional(),
  });
}
