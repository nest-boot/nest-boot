import type { GqlTypeReference } from "../types/gql-type-reference.type.js";
import type { TypeOptions } from "../types/type-options.type.js";

export interface TypeMetadata {
  typeFn: (type?: any) => GqlTypeReference;
  options: TypeOptions;
}
