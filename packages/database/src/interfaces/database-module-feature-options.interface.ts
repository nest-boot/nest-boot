import type { MigrationsOptions } from "@mikro-orm/core";

import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/** Subset of {@link DatabaseModuleOptions} contributed by a feature module and merged into the root connection. */
export interface DatabaseModuleFeatureOptions extends Pick<
  DatabaseModuleOptions,
  "contextName" | "entities"
> {
  /** Ordered migrations contributed by this module. */
  migrationsList?: MigrationsOptions["migrationsList"];
  /** Post-discovery hooks executed before the application's own hook. */
  discovery?: Pick<
    NonNullable<DatabaseModuleOptions["discovery"]>,
    "afterDiscovered"
  >;
}
