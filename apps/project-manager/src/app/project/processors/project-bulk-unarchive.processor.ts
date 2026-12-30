import { type JobExecution, Processor } from '@nest-boot/queue';

import { ProjectBulkUnarchiveJob } from '../jobs/project-bulk-unarchive.job.js';
import { ProjectBulkService } from '../services/project-bulk.service.js';

@Processor(ProjectBulkUnarchiveJob)
export class ProjectBulkUnarchiveProcessor {
  constructor(private readonly projectBulkService: ProjectBulkService) {}
  async process(job: JobExecution<typeof ProjectBulkUnarchiveJob>) {
    await this.projectBulkService.execute(job, {
      type: 'projectBulkUnarchive',
    });
  }
}
