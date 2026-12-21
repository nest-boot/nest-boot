import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { FileQueue } from "../queues/file.queue.js";
import { fileKeySegment } from "../utils/file-key-segment.util.js";

@Job(FileQueue, "import")
export class ImportFileJob extends BaseJob {
  readonly dataSchema = z.object({ id: z.string() });

  constructor() {
    super({
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: { age: 86400 },
    });
  }

  async enqueue(this: ImportFileJob, id: string) {
    // BullMQ reserves integer job IDs and uses colons to delimit Redis keys.
    const jobId = fileKeySegment(id);
    return await this.add({ id }, { jobId });
  }
}
