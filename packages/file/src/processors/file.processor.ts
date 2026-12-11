import { BaseProcessor, type Job, Processor } from "@nest-boot/queue";

import { FileQueue } from "../queues/file.queue.js";
import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Processor(FileQueue)
export class FileProcessor extends BaseProcessor {
  constructor(private readonly fileLifecycleService: FileLifecycleService) {
    super();
  }

  async processImport(job: Job<FileQueue, "import">): Promise<void> {
    await this.fileLifecycleService.processImport(
      job.data.id,
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    );
  }
}
