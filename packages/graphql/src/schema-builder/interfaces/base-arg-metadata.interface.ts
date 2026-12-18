import type { Abstract } from "@nestjs/common";

import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";

export interface BaseArgMetadata {
  target: Abstract<object>;
  methodName: string;
  typeFn: (type?: any) => GqlTypeReference;
  options: TypeOptions;
  index: number;
}
