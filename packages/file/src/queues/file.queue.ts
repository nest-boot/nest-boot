import { BaseQueue, type Job, Queue } from "@nest-boot/queue";
import { Inject, Optional } from "@nestjs/common";
import { z } from "zod";

import { MODULE_OPTIONS_TOKEN } from "../file.module-definition.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";

@Queue()
export class FileQueue extends BaseQueue {
  readonly jobSchemas = { import: { data: z.object({ id: z.uuid() }) } };

  constructor(
    @Optional() @Inject(MODULE_OPTIONS_TOKEN) options?: FileModuleOptions,
  ) {
    super(options?.queue);
  }

  async enqueue(
    this: FileQueue,
    id: string,
  ): Promise<Job<FileQueue, "import">> {
    return await this.add(
      "import",
      { id },
      {
        jobId: id,
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: true,
        removeOnFail: { age: 86400 },
      },
    );
  }
}
