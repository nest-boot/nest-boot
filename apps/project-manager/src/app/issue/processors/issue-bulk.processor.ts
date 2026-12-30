import { type JobExecution, Processor } from '@nest-boot/queue';

import { IssueBulkJob } from '../jobs/issue-bulk.job.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Processor(IssueBulkJob)
export class IssueBulkProcessor {
  constructor(private readonly issueBulkService: IssueBulkService) {}
  async process(job: JobExecution<typeof IssueBulkJob>) {
    await this.issueBulkService.execute(job, job.data.action);
  }
}
