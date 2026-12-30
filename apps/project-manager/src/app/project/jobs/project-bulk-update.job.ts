import { BaseJob, Job } from '@nest-boot/queue';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

import { projectBulkInputSchema } from '../schemas/project-bulk-action.schema.js';

@Job(BulkQueue)
export class ProjectBulkUpdateJob extends BaseJob {
  readonly dataSchema = bulkDataSchema.extend({
    input: projectBulkInputSchema,
  });
}
