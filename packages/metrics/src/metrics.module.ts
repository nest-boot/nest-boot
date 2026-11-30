import { createDynamicController } from "@nest-boot/common";
import { Global, Module, type Provider } from "@nestjs/common";
import {
  collectDefaultMetrics,
  Registry,
  type RegistryContentType,
} from "prom-client";

import { MetricsController } from "./controllers/metrics.controller.js";
import {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
} from "./metrics.module-definition.js";
import type { MetricsModuleOptions } from "./types/metrics-module-options.type.js";
import { resolveMetricsOptions } from "./utils/resolve-metrics-options.util.js";

const RegistryProvider: Provider<Registry<RegistryContentType>> = {
  provide: Registry,
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: MetricsModuleOptions) => {
    const registry = new Registry<RegistryContentType>();
    const collectorOptions = { ...options };
    delete collectorOptions.path;
    delete collectorOptions.decorators;

    collectDefaultMetrics({ ...collectorOptions, register: registry });

    return registry;
  },
};

const metricsController = createDynamicController(MetricsController, {
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: MetricsModuleOptions) =>
    resolveMetricsOptions(options),
});

/**
 * Prometheus metrics module.
 *
 * Provides a prom-client Registry with default metrics collection
 * and exposes a dynamic `/metrics` controller for Prometheus scraping.
 */
@Global()
@Module({
  controllers: [metricsController.controller],
  providers: [RegistryProvider, metricsController.provider],
  exports: [RegistryProvider],
})
export class MetricsModule extends ConfigurableModuleClass {}
