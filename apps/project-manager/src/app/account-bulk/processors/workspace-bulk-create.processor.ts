import { type JobContext, Processor } from '@nest-boot/queue';

import { WorkspaceBulkCreateJob } from '../jobs/workspace-bulk-create.job.js';
import { AccountBulkService } from '../services/account-bulk.service.js';

@Processor(WorkspaceBulkCreateJob)
export class WorkspaceBulkCreateProcessor {
  constructor(private readonly accountBulkService: AccountBulkService) {}

  async process(job: JobContext<typeof WorkspaceBulkCreateJob>) {
    await this.accountBulkService.createWorkspaces(job);
  }
}
