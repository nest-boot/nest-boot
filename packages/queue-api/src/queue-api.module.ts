import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./queue-api.module-definition.js";
import { QueueApiCoreModule } from "./queue-api-core.module.js";

/** Authenticated Job APIs using the application's database and auth configuration. */
@Module({
  imports: [QueueApiCoreModule],
  exports: [QueueApiCoreModule],
})
export class QueueApiModule extends ConfigurableModuleClass {}
