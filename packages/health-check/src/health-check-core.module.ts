import { Module } from "@nestjs/common";

import { HealthCheckRegistry } from "./health-check.registry.js";
import { HealthCheckService } from "./services/health-check.service.js";
import { HealthIndicatorService } from "./services/health-indicator.service.js";

/** Internal singleton core module providing health check services and registry. */
@Module({
  providers: [HealthCheckRegistry, HealthCheckService, HealthIndicatorService],
  exports: [HealthCheckService, HealthCheckRegistry, HealthIndicatorService],
})
export class HealthCheckCoreModule {}
