import { createDynamicController } from "@nest-boot/common";
import { Module } from "@nestjs/common";

import { HealthCheckController } from "./controllers/health-check.controller.js";
import { MODULE_OPTIONS_TOKEN } from "./health-check.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./health-check.module-definition.js";
import { HealthCheckRegistry } from "./health-check.registry.js";
import type { HealthCheckModuleOptions } from "./interfaces/health-check-module-options.interface.js";
import { HealthCheckService } from "./services/health-check.service.js";
import { HealthIndicatorService } from "./services/health-indicator.service.js";
import type { ResolvedHealthCheckOptions } from "./types/resolved-health-check-options.type.js";
import { resolveHealthCheckOptions } from "./utils/resolve-health-check-options.util.js";

const healthCheckController = createDynamicController(HealthCheckController, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: ResolvedHealthCheckOptions) => options,
});

/** Internal singleton core module providing health check services, registry, and dynamic `/health` route. */
@Module({
  controllers: [healthCheckController.controller],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (
        options?: HealthCheckModuleOptions,
      ): ResolvedHealthCheckOptions => resolveHealthCheckOptions(options),
    },
    {
      provide: HealthCheckRegistry,
      inject: [MODULE_OPTIONS_TOKEN],
      useFactory: (options: ResolvedHealthCheckOptions) =>
        new HealthCheckRegistry(options.enabled),
    },
    HealthCheckService,
    HealthIndicatorService,
    healthCheckController.provider,
  ],
  exports: [HealthCheckService, HealthCheckRegistry, HealthIndicatorService],
})
export class HealthCheckCoreModule {}
