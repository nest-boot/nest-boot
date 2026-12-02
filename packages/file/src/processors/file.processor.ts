import { EntityManager } from "@mikro-orm/core";
import { BaseProcessor, type Job, Processor } from "@nest-boot/queue";
import { Optional } from "@nestjs/common";

import { FileQueue } from "../queues/file.queue.js";
import { FileImportService } from "../services/file-import.service.js";

@Processor(FileQueue)
export class FileProcessor extends BaseProcessor {
  constructor(
    private readonly fileImportService: FileImportService,
    @Optional() private readonly em?: EntityManager,
  ) {
    super();
  }

  async processImport(job: Job<FileQueue, "import">): Promise<void> {
    if (!this.em) {
      throw new Error("File imports require DatabaseModule");
    }
    await this.fileImportService.process(
      this.em.fork(),
      job.data.id,
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    );
  }
}
