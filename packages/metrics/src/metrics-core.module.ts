import { Module, type Provider } from "@nestjs/common";
import {
  collectDefaultMetrics,
  Registry,
  type RegistryContentType,
} from "prom-client";

import { BASE_MODULE_OPTIONS_TOKEN } from "./metrics.module-definition.js";
import type { MetricsModuleOptions } from "./types/metrics-module-options.type.js";

const RegistryProvider: Provider<Registry<RegistryContentType>> = {
  provide: Registry,
  inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: MetricsModuleOptions) => {
    const registry = new Registry<RegistryContentType>();
    collectDefaultMetrics({ ...options, register: registry });
    return registry;
  },
};

/** Internal singleton core module providing the Prometheus metrics registry. */
@Module({
  providers: [RegistryProvider],
  exports: [RegistryProvider],
})
export class MetricsCoreModule {}
