import type { BaseArgMetadata } from "./base-arg-metadata.interface.js";

export interface ArgParamMetadata extends BaseArgMetadata {
  kind: "arg";
  name: string;
  description?: string;
  deprecationReason?: string;
}
