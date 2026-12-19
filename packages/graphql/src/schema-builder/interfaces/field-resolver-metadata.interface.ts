import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";
import type { BaseResolverMetadata } from "./base-resolver-metadata.interface.js";

export interface FieldResolverMetadata extends BaseResolverMetadata {
  kind: "internal" | "external";
  typeOptions?: TypeOptions;
  typeFn?: (type?: undefined) => GqlTypeReference;
}
