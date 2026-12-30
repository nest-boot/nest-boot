import { type JobExecution, Processor } from '@nest-boot/queue';

import { IssueBulkUnarchiveJob } from '../jobs/issue-bulk-unarchive.job.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Processor(IssueBulkUnarchiveJob)
export class IssueBulkUnarchiveProcessor {
  constructor(private readonly issueBulkService: IssueBulkService) {}
  async process(job: JobExecution<typeof IssueBulkUnarchiveJob>) {
    await this.issueBulkService.execute(job, { type: 'issueBulkUnarchive' });
  }
}
