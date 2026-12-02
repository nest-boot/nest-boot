import type { DatabaseFeatureOptions } from "./database-feature-options.interface.js";

/** Resolves a feature's entities after its configuration dependencies are ready. */
export interface DatabaseEntityLoader {
  load(): ReturnType<DatabaseFeatureOptions["useFactory"]>;
}
