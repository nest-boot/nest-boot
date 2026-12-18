import type { Abstract } from "@nestjs/common";

import type { ResolveTypeFn } from "../../types/resolve-type-fn.type.js";
import type { ClassMetadata } from "./class-metadata.interface.js";

export interface InterfaceMetadata extends ClassMetadata {
  resolveType?: ResolveTypeFn;
  interfaces?:
    | Abstract<object>
    | Abstract<object>[]
    | (() => Abstract<object> | Abstract<object>[]);
}
