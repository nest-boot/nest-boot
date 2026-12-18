import type { Abstract } from "@nestjs/common";

import type { DirectiveMetadata } from "./directive-metadata.interface.js";
import type { PropertyMetadata } from "./property-metadata.interface.js";

export interface ClassMetadata {
  target: Abstract<object>;
  name: string;
  description?: string;
  isAbstract?: boolean;
  directives?: DirectiveMetadata[];
  extensions?: Record<string, unknown>;
  properties?: PropertyMetadata[];
  inheritDescription?: boolean;
  isOneOf?: boolean; // For '@oneOf' input types
}
