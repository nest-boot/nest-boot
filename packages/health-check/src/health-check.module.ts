import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./health-check.module-definition.js";
import { HealthCheckCoreModule } from "./health-check-core.module.js";

/**
 * Provides a shared health check registry, service, and dynamic `GET /health`
 * controller marked with `@Public()` by default.
 */
@Module({
  imports: [HealthCheckCoreModule],
  exports: [HealthCheckCoreModule],
})
export class HealthCheckModule extends ConfigurableModuleClass {}
