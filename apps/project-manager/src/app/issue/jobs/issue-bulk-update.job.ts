import { Job } from '@nest-boot/queue';

import { BaseBulkJob } from '@/app/common/base-bulk-job.js';
import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

import { issueBulkInputSchema } from '../schemas/issue-bulk-action.schema.js';
import { issueBulkPermissions } from '../utils/issue-bulk-permissions.util.js';

@Job(BulkQueue)
export class IssueBulkUpdateJob extends BaseBulkJob {
  readonly dataSchema = bulkDataSchema.extend({ input: issueBulkInputSchema });
  readonly permissions = issueBulkPermissions('update');
}
