import type { ForkOptions } from "@mikro-orm/core";
import { MikroOrmModuleOptions as BaseDatabaseModuleOptions } from "@mikro-orm/nestjs";

/** Configuration options for the MikroORM module (excludes context management handled internally). */
export type DatabaseModuleOptions = Omit<
  BaseDatabaseModuleOptions,
  "registerRequestContext" | "context" | "forRoutesPath"
> & {
  /**
   * Creates the native database session for each request-scoped EntityManager.
   * Runs synchronously inside RequestContext, before authentication middleware.
   * Return undefined to leave the fork without an explicit session override.
   */
  session?: () => ForkOptions["session"];

  /**
   * Whether to register the database health indicator and mount `HealthCheckModule`,
   * defaulting to `true`.
   */
  healthCheck?: boolean;
};
