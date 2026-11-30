import type { Options } from "@mikro-orm/core";

/** Resolves a feature's entities after its configuration dependencies are ready. */
export interface DatabaseEntityLoader {
  load(): Options["entities"] | Promise<Options["entities"]>;
}
