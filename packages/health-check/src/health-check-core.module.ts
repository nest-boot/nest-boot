import { createDynamicController } from "@nest-boot/common";
import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";

import { HealthCheckController } from "./controllers/health-check.controller.js";
import { MODULE_OPTIONS_TOKEN } from "./health-check.module-definition.js";
import { HealthCheckRegistry } from "./health-check.registry.js";
import type { HealthCheckModuleOptions } from "./interfaces/health-check-module-options.interface.js";
import { HealthCheckService } from "./services/health-check.service.js";
import { resolveHealthCheckOptions } from "./utils/resolve-health-check-options.util.js";

const healthCheckController = createDynamicController(HealthCheckController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: HealthCheckModuleOptions) =>
    resolveHealthCheckOptions(options),
});

/** Internal singleton core module providing health check registry and dynamic `/health` route. */
@Module({
  imports: [TerminusModule],
  controllers: [healthCheckController.controller],
  providers: [
    HealthCheckService,
    HealthCheckRegistry,
    healthCheckController.provider,
  ],
  exports: [HealthCheckService, HealthCheckRegistry],
})
export class HealthCheckCoreModule {}
