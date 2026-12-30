import { RunAsSubmitter } from '@nest-boot/auth/queue';
import { BaseJob, Job } from '@nest-boot/queue';

import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkUpdatePayloadSchema } from '@/app/common/utils/bulk-update-payload-schema.util.js';

import { ProjectBulkUpdateInput } from '../dtos/project-bulk-update.input.js';

@Job(BulkQueue)
@RunAsSubmitter()
export class ProjectBulkUpdateJob extends BaseJob {
  readonly payloadSchema = bulkUpdatePayloadSchema(ProjectBulkUpdateInput);
}
