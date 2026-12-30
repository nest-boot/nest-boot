import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';

import { userBulkPayloadSchema } from '../schemas/user-bulk-payload.schema.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class UserBulkUnbanJob extends BaseJob {
  readonly payloadSchema = userBulkPayloadSchema;
}
