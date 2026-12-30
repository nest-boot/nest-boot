import type { JobPermission } from '@nest-boot/auth';
import { WorkspaceFile } from '@nest-boot/file';
import { Job } from '@nest-boot/queue';

import { BaseBulkJob } from '@/app/common/base-bulk-job.js';
import { BulkQueue } from '@/app/common/queues/bulk.queue.js';
import { bulkDataSchema } from '@/app/common/schemas/bulk-data.schema.js';

@Job(BulkQueue)
export class WorkspaceFileBulkDeleteJob extends BaseBulkJob {
  readonly dataSchema = bulkDataSchema;
  permissions(): JobPermission[] {
    return [
      [WorkspaceFile, 'read'],
      [WorkspaceFile, 'delete'],
    ];
  }
}
