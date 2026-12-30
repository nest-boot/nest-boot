import { type JobContext, Processor } from "@nest-boot/queue";

import { ImportFileJob } from "../jobs/import-file.job.js";
import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Processor(ImportFileJob)
export class ImportFileProcessor {
  constructor(private readonly fileLifecycleService: FileLifecycleService) {}

  async process(job: JobContext<typeof ImportFileJob>): Promise<void> {
    await this.fileLifecycleService.processImport(
      job.payload.id,
      job.attemptsMade + 1 >= job.maxAttempts,
    );
  }
}
