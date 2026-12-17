import type {
  ReturnTypeFunc,
  ReturnTypeFuncValue,
} from "#engine/graphql/index.js";

import type { ResolvedValue } from "../types/resolved-value.type.js";
import type { WithComplexity } from "../types/with-complexity.type.js";

export interface RootResolverDecorator<Options> {
  (name?: string): MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    typeFunc: ReturnTypeFunc<T>,
    options?: WithComplexity<Options, ResolvedValue<NoInfer<T>>>,
  ): MethodDecorator;
}
