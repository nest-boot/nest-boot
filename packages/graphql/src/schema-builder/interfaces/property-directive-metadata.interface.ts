import type { DirectiveMetadata } from "./directive-metadata.interface.js";

export interface PropertyDirectiveMetadata extends DirectiveMetadata {
  fieldName: string;
}
