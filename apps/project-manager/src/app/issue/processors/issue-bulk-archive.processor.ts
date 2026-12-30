import { type JobContext, Processor } from '@nest-boot/queue';

import { IssueBulkArchiveJob } from '../jobs/issue-bulk-archive.job.js';
import { IssueBulkService } from '../services/issue-bulk.service.js';

@Processor(IssueBulkArchiveJob)
export class IssueBulkArchiveProcessor {
  constructor(private readonly issueBulkService: IssueBulkService) {}
  async process(job: JobContext<typeof IssueBulkArchiveJob>) {
    await this.issueBulkService.archive(job);
  }
}
