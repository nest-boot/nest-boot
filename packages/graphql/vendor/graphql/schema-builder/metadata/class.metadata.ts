import { DirectiveMetadata } from "./directive.metadata.js";
import { PropertyMetadata } from "./property.metadata.js";

export interface ClassMetadata {
  target: Function;
  name: string;
  description?: string;
  isAbstract?: boolean;
  directives?: DirectiveMetadata[];
  extensions?: Record<string, unknown>;
  properties?: PropertyMetadata[];
  inheritDescription?: boolean;
  isOneOf?: boolean; // For '@oneOf' input types
}
