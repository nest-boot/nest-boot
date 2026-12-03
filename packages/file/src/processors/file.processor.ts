import { EntityManager } from "@mikro-orm/core";
import { BaseProcessor, type Job, Processor } from "@nest-boot/queue";
import { Optional } from "@nestjs/common";

import { FileQueue } from "../queues/file.queue.js";
import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Processor(FileQueue)
export class FileProcessor extends BaseProcessor {
  constructor(
    private readonly fileLifecycleService: FileLifecycleService,
    @Optional() private readonly em?: EntityManager,
  ) {
    super();
  }

  async processImport(job: Job<FileQueue, "import">): Promise<void> {
    if (!this.em) {
      throw new Error("File imports require DatabaseModule");
    }
    await this.fileLifecycleService.processImport(
      this.em.fork(),
      job.data.id,
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    );
  }
}
