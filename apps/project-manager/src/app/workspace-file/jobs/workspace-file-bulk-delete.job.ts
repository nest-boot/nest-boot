import { BaseJob, Job } from '@nest-boot/queue';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

@Job(BulkQueue)
export class WorkspaceFileBulkDeleteJob extends BaseJob {
  readonly dataSchema = bulkDataSchema;
}
