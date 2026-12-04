import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";

/** Subset of {@link DatabaseModuleOptions} contributed by a feature module and merged into the root connection. */
export interface DatabaseModuleFeatureOptions extends Pick<
  DatabaseModuleOptions,
  "contextName" | "entities"
> {
  /** Custom repository classes decorated with `@Repository(Entity)` to register and export. */
  repositories?: readonly EntityRepositoryConstructor[];
  /** Post-discovery hooks executed before the application's own hook. */
  discovery?: Pick<
    NonNullable<DatabaseModuleOptions["discovery"]>,
    "afterDiscovered"
  >;
}
