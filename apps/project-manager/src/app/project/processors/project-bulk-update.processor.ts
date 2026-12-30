import { type JobContext, Processor } from '@nest-boot/queue';

import { ProjectBulkUpdateJob } from '../jobs/project-bulk-update.job.js';
import { ProjectBulkService } from '../services/project-bulk.service.js';

@Processor(ProjectBulkUpdateJob)
export class ProjectBulkUpdateProcessor {
  constructor(private readonly projectBulkService: ProjectBulkService) {}
  async process(job: JobContext<typeof ProjectBulkUpdateJob>) {
    await this.projectBulkService.update(job);
  }
}
