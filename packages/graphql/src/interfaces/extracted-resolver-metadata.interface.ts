import type { Abstract } from "@nestjs/common";

import type { ResolverMetadata } from "./resolver-metadata.interface.js";

export interface ExtractedResolverMetadata extends ResolverMetadata {
  isPropertyResolver: boolean;
  /** The class of the instance the handler was found on. */
  target: Abstract<object>;
  /** The class whose prototype declares the handler method. */
  declaredOn: Abstract<object>;
}
