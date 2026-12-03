import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./queue.module-definition.js";
import { QueueCoreModule } from "./queue-core.module.js";

/** Redis queues, event readers and explicitly started Workers. */
@Module({
  imports: [QueueCoreModule],
  exports: [QueueCoreModule],
})
export class QueueModule extends ConfigurableModuleClass {}
