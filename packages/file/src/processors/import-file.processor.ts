import { type JobExecution, Processor } from "@nest-boot/queue";

import { ImportFileJob } from "../jobs/import-file.job.js";
import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Processor(ImportFileJob)
export class ImportFileProcessor {
  constructor(private readonly fileLifecycleService: FileLifecycleService) {}

  async process(job: JobExecution<typeof ImportFileJob>): Promise<void> {
    await this.fileLifecycleService.processImport(
      job.data.id,
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    );
  }
}
