import type { Constructor } from "@mikro-orm/core";
import type { Migration } from "@mikro-orm/migrations";

import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/** Subset of {@link DatabaseModuleOptions} contributed by a feature module and merged into the root connection. */
export interface DatabaseModuleFeatureOptions extends Pick<
  DatabaseModuleOptions,
  "contextName" | "entities"
> {
  /** MikroORM migration classes in execution order. */
  migrations?: Constructor<Migration>[];
  /** Metadata and post-discovery hooks executed before the application's own hook. */
  discovery?: Pick<
    NonNullable<DatabaseModuleOptions["discovery"]>,
    "onMetadata" | "afterDiscovered"
  >;
}
