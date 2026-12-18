import { Type } from "@nestjs/common";

import type { ResolveTypeFn } from "../../types/resolve-type-fn.type.js";

export interface UnionMetadata<
  T extends readonly Type<unknown>[] = readonly Type<unknown>[],
> {
  name: string;
  typesFn: () => T;
  id: symbol;
  description?: string;
  resolveType?: ResolveTypeFn;
  directives?: string[];
}
