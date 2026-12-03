import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./metrics.module-definition.js";
import { MetricsCoreModule } from "./metrics-core.module.js";

/**
 * Prometheus metrics module.
 *
 * Provides a prom-client Registry with default metrics collection
 * and exposes a dynamic `/metrics` controller for Prometheus scraping.
 */
@Module({
  imports: [MetricsCoreModule],
  exports: [MetricsCoreModule],
})
export class MetricsModule extends ConfigurableModuleClass {}
