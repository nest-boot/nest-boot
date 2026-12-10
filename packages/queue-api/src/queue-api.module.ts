import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./queue-api.module-definition.js";
import { QueueApiCoreModule } from "./queue-api-core.module.js";

/**
 * Authenticated Job APIs using the application's database and auth configuration.
 * Call `QueueApiModule.forRoot()` (or `forRootAsync()`) in the root module to mount
 * `JobResolver` with optional class decorators.
 */
@Module({
  imports: [QueueApiCoreModule],
  exports: [QueueApiCoreModule],
})
export class QueueApiModule extends ConfigurableModuleClass {}
