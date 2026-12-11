import { BaseProcessor, type Job, Processor } from "@nest-boot/queue";

import { JobQueue } from "../queues/job.queue.js";
import { JobHistoryService } from "../services/job-history.service.js";

/** Sends queue events and scheduled cleanup tasks to the history service. */
@Processor(JobQueue)
export class JobProcessor extends BaseProcessor {
  constructor(private readonly jobHistoryService: JobHistoryService) {
    super();
  }

  async processCleanup(_job: Job<JobQueue, "cleanup">) {
    await this.jobHistoryService.cleanup();
  }

  async processSync(job: Job<JobQueue, "sync">) {
    await this.jobHistoryService.sync(job.data);
  }
}
