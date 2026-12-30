import { type JobExecution, Processor } from '@nest-boot/queue';

import { IssueBulkDeleteJob } from '../jobs/issue-bulk-delete.job.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Processor(IssueBulkDeleteJob)
export class IssueBulkDeleteProcessor {
  constructor(private readonly issueBulkService: IssueBulkService) {}
  async process(job: JobExecution<typeof IssueBulkDeleteJob>) {
    await this.issueBulkService.execute(job, { type: 'issueBulkDelete' });
  }
}
