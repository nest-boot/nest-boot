import { type JobExecution, Processor } from '@nest-boot/queue';

import { WorkspaceFileBulkJob } from '../jobs/workspace-file-bulk.job.js';
import { WorkspaceFileBulkService } from '../services/workspace-file-bulk.service.js';

@Processor(WorkspaceFileBulkJob)
export class WorkspaceFileBulkProcessor {
  constructor(
    private readonly workspaceFileBulkService: WorkspaceFileBulkService,
  ) {}
  async process(job: JobExecution<typeof WorkspaceFileBulkJob>) {
    await this.workspaceFileBulkService.execute(job);
  }
}
