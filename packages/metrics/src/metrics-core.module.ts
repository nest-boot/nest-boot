import { createDynamicController } from "@nest-boot/common";
import { Module, type Provider } from "@nestjs/common";
import {
  collectDefaultMetrics,
  Registry,
  type RegistryContentType,
} from "prom-client";

import { MetricsController } from "./controllers/metrics.controller.js";
import type { ResolvedMetricsEndpointOptions } from "./interfaces/resolved-metrics-endpoint-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "./metrics.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./metrics.module-definition.js";
import type { MetricsModuleOptions } from "./types/metrics-module-options.type.js";
import { resolveMetricsOptions } from "./utils/resolve-metrics-options.util.js";

const metricsOptionsProvider: Provider<MetricsModuleOptions> = {
  provide: MODULE_OPTIONS_TOKEN,
  inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: MetricsModuleOptions): MetricsModuleOptions => {
    const rawOptions = options ?? {};
    const endpoint = resolveMetricsOptions(rawOptions);

    return {
      ...rawOptions,
      path: endpoint.path,
      decorators: endpoint.decorators,
    };
  },
};

const RegistryProvider: Provider<Registry<RegistryContentType>> = {
  provide: Registry,
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: MetricsModuleOptions) => {
    const registry = new Registry<RegistryContentType>();
    const collector = { ...options };
    delete collector.path;
    delete collector.decorators;

    collectDefaultMetrics({ ...collector, register: registry });

    return registry;
  },
};

const metricsController = createDynamicController(MetricsController, {
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (
    options: MetricsModuleOptions,
  ): ResolvedMetricsEndpointOptions => ({
    path: options.path ?? "/metrics",
    decorators: options.decorators ?? [],
  }),
});

/** Internal singleton core module providing the Prometheus metrics registry and endpoint. */
@Module({
  controllers: [metricsController.controller],
  providers: [
    metricsOptionsProvider,
    RegistryProvider,
    metricsController.provider,
  ],
  exports: [RegistryProvider],
})
export class MetricsCoreModule {}
