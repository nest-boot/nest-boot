import type { Abstract } from "@nestjs/common";

import type { ClassMetadata } from "./class-metadata.interface.js";

export interface ObjectTypeMetadata extends ClassMetadata {
  cost?: number;
  interfaces?:
    | Abstract<object>
    | Abstract<object>[]
    | (() => Abstract<object> | Abstract<object>[]);
}
