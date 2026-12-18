import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";

import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";
import type { BaseResolverMetadata } from "./base-resolver-metadata.interface.js";

export interface FieldResolverMetadata extends BaseResolverMetadata {
  kind: "internal" | "external";
  typeOptions?: TypeOptions;
  typeFn?: (type?: undefined) => GqlTypeReference;
  objectTypeFn?: (of?: undefined) => Type<unknown> | Abstract<object>;
}
