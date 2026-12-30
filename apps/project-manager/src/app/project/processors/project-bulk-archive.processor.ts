import { type JobContext, Processor } from '@nest-boot/queue';

import { ProjectBulkArchiveJob } from '../jobs/project-bulk-archive.job.js';
import { ProjectBulkService } from '../services/project-bulk.service.js';

@Processor(ProjectBulkArchiveJob)
export class ProjectBulkArchiveProcessor {
  constructor(private readonly projectBulkService: ProjectBulkService) {}
  async process(job: JobContext<typeof ProjectBulkArchiveJob>) {
    await this.projectBulkService.archive(job);
  }
}
