import type { ForkOptions, MigrationsOptions } from "@mikro-orm/core";
import { MikroOrmModuleOptions as BaseDatabaseModuleOptions } from "@mikro-orm/nestjs";

/**
 * Configuration options for the MikroORM module (excludes context management handled internally
 * and root `subscribers`, which should be registered as `@Injectable()` providers via
 * `em.getEventManager().registerSubscriber(this)`).
 */
export type DatabaseModuleOptions = Omit<
  BaseDatabaseModuleOptions,
  | "registerRequestContext"
  | "context"
  | "forRoutesPath"
  | "subscribers"
  | "seeder"
  | "migrations"
  | "debug"
> & {
  /** Log entity discovery and ordinary queries in addition to slow queries. Defaults to ConfigService.isDebug. */
  debug?: boolean;
  /** Register migration classes through DatabaseModule.forFeature(). */
  migrations?: Omit<MigrationsOptions, "migrationsList">;
  /**
   * Creates the native database session for each request-scoped EntityManager.
   * Runs synchronously inside RequestContext, before authentication middleware.
   * Return undefined to leave the fork without an explicit session override.
   */
  session?: () => ForkOptions["session"];

  /**
   * Whether to register the database health indicator,
   * defaulting to `true`.
   */
  healthCheck?: boolean;

  /**
   * Disallowed in root options; register `EventSubscriber` classes as singleton
   * `@Injectable()` providers in their owning module and call
   * `em.getEventManager().registerSubscriber(this)` in the constructor.
   */
  subscribers?: never;
};
