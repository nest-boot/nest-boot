import { type JobContext, Processor } from "@nest-boot/queue";

import { SyncJob } from "../jobs/sync.job.js";
import { JobHistoryService } from "../services/job-history.service.js";

@Processor(SyncJob)
export class SyncProcessor {
  constructor(private readonly jobHistoryService: JobHistoryService) {}
  async process(job: JobContext<typeof SyncJob>) {
    await this.jobHistoryService.sync(job.payload);
  }
}
