import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";

export interface ResolverClassMetadata {
  target: Abstract<object>;
  typeFn: (of?: undefined) => Type<unknown> | Abstract<object>;
  isAbstract?: boolean;
  parent?: ResolverClassMetadata;
}
