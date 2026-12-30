import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { FileQueue } from "../queues/file.queue.js";

@Job(FileQueue, "import")
export class ImportFileJob extends BaseJob {
  readonly payloadSchema = z.object({ id: z.uuid() });

  constructor() {
    super({
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: { age: 86400 },
    });
  }

  async enqueue(this: ImportFileJob, id: string) {
    return await this.add({ id }, { jobId: id });
  }
}
