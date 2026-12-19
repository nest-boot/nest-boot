import type { Abstract } from "@nestjs/common";

import type { Complexity } from "../../types/complexity.type.js";
import type { ClassMetadata } from "./class-metadata.interface.js";

export interface ObjectTypeMetadata extends ClassMetadata {
  /** The schema stores estimators for heterogeneous results without calling them. */
  complexity?: Complexity<never>;
  interfaces?:
    | Abstract<object>
    | Abstract<object>[]
    | (() => Abstract<object> | Abstract<object>[]);
}
