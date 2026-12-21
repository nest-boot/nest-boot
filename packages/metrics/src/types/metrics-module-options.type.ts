import type {
  DefaultMetricsCollectorConfiguration,
  RegistryContentType,
} from "@prometheus-io/client";

/** Configuration options for the Prometheus default metrics collector. */
export type MetricsModuleOptions<
  T extends RegistryContentType = RegistryContentType,
> = Omit<DefaultMetricsCollectorConfiguration<T>, "register">;
