import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./metrics.module-definition.js";
import { MetricsCoreModule } from "./metrics-core.module.js";

/**
 * Provides a shared Prometheus `Registry`. Call `MetricsModule.forRoot()` (or
 * `forRootAsync()`) in the root module to mount the `/metrics` HTTP endpoint.
 */
@Module({
  imports: [MetricsCoreModule],
  exports: [MetricsCoreModule],
})
export class MetricsModule extends ConfigurableModuleClass {}
