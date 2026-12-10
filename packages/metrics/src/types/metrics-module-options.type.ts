import type {
  DefaultMetricsCollectorConfiguration,
  RegistryContentType,
} from "prom-client";

/** Configuration options for the Prometheus default metrics collector. */
export type MetricsModuleOptions<
  T extends RegistryContentType = RegistryContentType,
> = Omit<DefaultMetricsCollectorConfiguration<T>, "register">;
