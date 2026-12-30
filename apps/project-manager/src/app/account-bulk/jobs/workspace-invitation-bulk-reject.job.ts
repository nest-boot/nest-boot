import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkPayloadSchema } from '@/app/common/schemas/bulk-payload.schema.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class WorkspaceInvitationBulkRejectJob extends BaseJob {
  readonly payloadSchema = bulkPayloadSchema;
}
