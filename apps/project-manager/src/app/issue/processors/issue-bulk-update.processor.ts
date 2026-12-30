import { type JobContext, Processor } from '@nest-boot/queue';

import { IssueBulkUpdateJob } from '../jobs/issue-bulk-update.job.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Processor(IssueBulkUpdateJob)
export class IssueBulkUpdateProcessor {
  constructor(private readonly issueBulkService: IssueBulkService) {}
  async process(job: JobContext<typeof IssueBulkUpdateJob>) {
    await this.issueBulkService.update(job);
  }
}
