import { UserBanInput } from '@nest-boot/auth';
import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';
import { toZodSchema } from '@nest-boot/validator';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';

import { userBulkPayloadSchema } from '../schemas/user-bulk-payload.schema.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class UserBulkBanJob extends BaseJob {
  readonly payloadSchema = userBulkPayloadSchema.extend({
    input: toZodSchema(UserBanInput).strict(),
  });
}
