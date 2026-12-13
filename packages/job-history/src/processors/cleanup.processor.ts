import { type JobExecution, Processor } from "@nest-boot/queue";

import { CleanupJob } from "../jobs/cleanup.job.js";
import { JobHistoryService } from "../services/job-history.service.js";

@Processor(CleanupJob)
export class CleanupProcessor {
  constructor(private readonly jobHistoryService: JobHistoryService) {}
  async process(_job: JobExecution<typeof CleanupJob>) {
    await this.jobHistoryService.cleanup();
  }
}
