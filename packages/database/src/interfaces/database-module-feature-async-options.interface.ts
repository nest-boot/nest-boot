import type { MaybePromise } from "@mikro-orm/core";
import type { FactoryProvider, ModuleMetadata } from "@nestjs/common";

import type { DatabaseModuleFeatureOptions } from "./database-module-feature-options.interface.js";

/** Asynchronous feature registration options for {@link DatabaseModule.forFeatureAsync}. */
export interface DatabaseModuleFeatureAsyncOptions extends Pick<
  ModuleMetadata,
  "imports"
> {
  /** Singleton configuration providers injected into {@link useFactory}. */
  inject?: FactoryProvider["inject"];
  /** Resolves the feature options before ORM metadata discovery. */
  useFactory: (
    ...args: any[]
  ) => MaybePromise<Omit<DatabaseModuleFeatureOptions, "contextName">>;
  /** Target database connection name. Defaults to `"default"`. */
  contextName?: string;
}
