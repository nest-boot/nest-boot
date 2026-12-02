import type { MaybePromise } from "@mikro-orm/core";
import type { ModuleRef } from "@nestjs/core";

import type { DatabaseModuleFeatureOptions } from "./database-module-feature-options.interface.js";

/** Internal descriptor bridging a feature module registration to {@link DatabaseFeatureRegistry}. */
export interface DatabaseFeatureRegistration {
  /** Target database connection name. */
  readonly contextName: string;
  /** Resolves the contributed feature within its declaring module context. */
  resolve(
    moduleRef: ModuleRef,
  ): MaybePromise<Omit<DatabaseModuleFeatureOptions, "contextName">>;
}
