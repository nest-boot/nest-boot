import type { Abstract } from "@nestjs/common";

import type { Complexity } from "../../types/complexity.type.js";
import type { MethodArgsMetadata } from "../types/method-args-metadata.type.js";
import type { DirectiveMetadata } from "./directive-metadata.interface.js";
import type { ResolverClassMetadata } from "./resolver-class-metadata.interface.js";

export interface BaseResolverMetadata {
  target: Abstract<object>;
  methodName: string;
  schemaName: string;
  description?: string;
  deprecationReason?: string;
  methodArgs?: MethodArgsMetadata[];
  classMetadata?: ResolverClassMetadata;
  directives?: DirectiveMetadata[];
  extensions?: Record<string, unknown>;
  complexity?: Complexity;
}
