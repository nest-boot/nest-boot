import { type JobExecution, Processor } from '@nest-boot/queue';

import { ProjectBulkJob } from '../jobs/project-bulk.job.js';
import { ProjectBulkService } from '../services/project-bulk.service.js';

@Processor(ProjectBulkJob)
export class ProjectBulkProcessor {
  constructor(private readonly projectBulkService: ProjectBulkService) {}
  async process(job: JobExecution<typeof ProjectBulkJob>) {
    await this.projectBulkService.execute(job, job.data.action);
  }
}
