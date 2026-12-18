import type { Abstract } from "@nestjs/common";

import type { ClassMetadata } from "./class-metadata.interface.js";

export interface ObjectTypeMetadata extends ClassMetadata {
  interfaces?:
    | Abstract<object>
    | Abstract<object>[]
    | (() => Abstract<object> | Abstract<object>[]);
}
