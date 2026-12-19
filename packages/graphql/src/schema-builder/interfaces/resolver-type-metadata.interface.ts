import type { Abstract } from "@nestjs/common";

import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";
import type { BaseResolverMetadata } from "./base-resolver-metadata.interface.js";

export interface ResolverTypeMetadata extends BaseResolverMetadata {
  /** The class declaring the handler, once `target` is the resolver class that inherits it. */
  declaredOn?: Abstract<object>;
  typeFn: (type?: undefined) => GqlTypeReference;
  returnTypeOptions: TypeOptions;
  mutationComplexity?: number;
}
