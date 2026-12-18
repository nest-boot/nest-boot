import type { Abstract } from "@nestjs/common";

import type { ResolverMetadata } from "./resolver-metadata.interface.js";

/**
 * A handler found by an explorer, along with the classes `groupMetadata()`
 * needs to tell which of two handlers of the same field takes precedence.
 */
export interface ExploredResolverMetadata extends ResolverMetadata {
  /** The class of the instance the handler was found on. */
  target?: Abstract<object>;
  /** The class whose prototype declares the handler method. */
  declaredOn?: Abstract<object>;
}
