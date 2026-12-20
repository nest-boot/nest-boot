import type { Abstract } from "@nestjs/common";

import type { ListSize } from "../../interfaces/list-size.interface.js";
import type { Cost } from "../../types/cost.type.js";
import type { GqlTypeReference } from "../../types/gql-type-reference.type.js";
import type { TypeOptions } from "../../types/type-options.type.js";
import type { MethodArgsMetadata } from "../types/method-args-metadata.type.js";
import type { DirectiveMetadata } from "./directive-metadata.interface.js";

export interface PropertyMetadata {
  schemaName: string;
  name: string;
  typeFn: () => GqlTypeReference;
  target: Abstract<object>;
  options: TypeOptions;
  description?: string;
  deprecationReason?: string;
  methodArgs?: MethodArgsMetadata[];
  directives?: DirectiveMetadata[];
  extensions?: Record<string, unknown>;
  cost?: Cost;
  listSize?: ListSize;
}
