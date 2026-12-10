import type { HealthCheckModuleOptions } from "../interfaces/health-check-module-options.interface.js";

/** Normalized health check endpoint options applied to the controller subclass. */
export type ResolvedHealthCheckOptions = Required<HealthCheckModuleOptions>;
