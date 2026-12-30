import { type JobExecution, Processor } from '@nest-boot/queue';

import { IssueBulkArchiveJob } from '../jobs/issue-bulk-archive.job.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Processor(IssueBulkArchiveJob)
export class IssueBulkArchiveProcessor {
  constructor(private readonly issueBulkService: IssueBulkService) {}
  async process(job: JobExecution<typeof IssueBulkArchiveJob>) {
    await this.issueBulkService.execute(job, { type: 'issueBulkArchive' });
  }
}
