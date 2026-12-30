import { type JobContext, Processor } from '@nest-boot/queue';

import { ProjectBulkDeleteJob } from '../jobs/project-bulk-delete.job.js';
import { ProjectBulkService } from '../services/project-bulk.service.js';

@Processor(ProjectBulkDeleteJob)
export class ProjectBulkDeleteProcessor {
  constructor(private readonly projectBulkService: ProjectBulkService) {}
  async process(job: JobContext<typeof ProjectBulkDeleteJob>) {
    await this.projectBulkService.delete(job);
  }
}
