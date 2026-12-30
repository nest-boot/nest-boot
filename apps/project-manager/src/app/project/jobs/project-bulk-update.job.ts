import { Job } from '@nest-boot/queue';

import { BaseBulkJob } from '@/app/common/base-bulk-job.js';
import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

import { projectBulkInputSchema } from '../schemas/project-bulk-action.schema.js';
import { projectBulkPermissions } from '../utils/project-bulk-permissions.util.js';

@Job(BulkQueue)
export class ProjectBulkUpdateJob extends BaseBulkJob {
  readonly dataSchema = bulkDataSchema.extend({
    input: projectBulkInputSchema,
  });
  readonly permissions = projectBulkPermissions('update');
}
