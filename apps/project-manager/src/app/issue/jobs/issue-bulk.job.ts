import { BaseJob, Job } from '@nest-boot/queue';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

import { issueBulkActionSchema } from '../schemas/issue-bulk-action.schema.js';

// Keep the original handler registered for queued jobs and retained history.
@Job(BulkQueue)
export class IssueBulkJob extends BaseJob {
  readonly dataSchema = bulkDataSchema.extend({
    action: issueBulkActionSchema,
  });
}
