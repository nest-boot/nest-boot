import type { MaybePromise, Options } from "@mikro-orm/core";
import type { FactoryProvider, ModuleMetadata } from "@nestjs/common";

import type { DatabaseEntityMapping } from "./database-entity-mapping.interface.js";

/** Entity registrations resolved before ORM discovery, using only configuration dependencies. */
export interface DatabaseFeatureOptions extends Pick<
  ModuleMetadata,
  "imports"
> {
  /** Singleton configuration providers visible through the imported modules. */
  inject?: FactoryProvider["inject"];
  /** Returns entities or a mapping with a post-discovery hook, before ORM initialization. */
  useFactory: (
    ...dependencies: any[]
  ) => MaybePromise<Options["entities"] | DatabaseEntityMapping>;
  /** Database connection receiving the registrations. Defaults to the default connection. */
  contextName?: string;
}
