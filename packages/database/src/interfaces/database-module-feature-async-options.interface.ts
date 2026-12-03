import type { MaybePromise } from "@mikro-orm/core";
import type { FactoryProvider, ModuleMetadata } from "@nestjs/common";

import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { DatabaseModuleFeatureOptions } from "./database-module-feature-options.interface.js";

/** Asynchronous feature registration options for {@link DatabaseModule.forFeatureAsync}. */
export interface DatabaseModuleFeatureAsyncOptions extends Pick<
  ModuleMetadata,
  "imports"
> {
  /** Repository subclasses decorated with `@Repository(Entity)` registered and exported by this feature module. */
  repositories?: readonly EntityRepositoryConstructor[];
  /** Singleton configuration providers injected into {@link useFactory}. */
  inject?: FactoryProvider["inject"];
  /** Resolves the feature options before ORM metadata discovery. */
  useFactory: (...args: any[]) => MaybePromise<
    Omit<DatabaseModuleFeatureOptions, "contextName" | "repositories"> & {
      repositories?: never;
    }
  >;
  /** Target database connection name. Defaults to `"default"`. */
  contextName?: string;
}
