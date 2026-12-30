import { type JobExecution, Processor } from '@nest-boot/queue';

import { WorkspaceFileBulkDeleteJob } from '../jobs/workspace-file-bulk-delete.job.js';
import { WorkspaceFileBulkService } from '../services/workspace-file-bulk.service.js';

@Processor(WorkspaceFileBulkDeleteJob)
export class WorkspaceFileBulkDeleteProcessor {
  constructor(
    private readonly workspaceFileBulkService: WorkspaceFileBulkService,
  ) {}
  async process(job: JobExecution<typeof WorkspaceFileBulkDeleteJob>) {
    await this.workspaceFileBulkService.execute(job);
  }
}
