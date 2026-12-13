import { BaseQueue, Queue } from "@nest-boot/queue";
import { Inject } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../file.constants.js";
import type { FileModuleOptions } from "../interfaces/file-module-options.interface.js";

@Queue()
export class FileQueue extends BaseQueue {
  constructor(@Inject(MODULE_OPTIONS_TOKEN) options: FileModuleOptions) {
    super(options.queue);
  }
}
