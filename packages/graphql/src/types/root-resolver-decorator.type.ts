import type {
  ReturnTypeFunc,
  ReturnTypeFuncValue,
} from "#engine/graphql/index.js";

import type { ResolvedValue } from "./resolved-value.type.js";
import type { WithComplexity } from "./with-complexity.type.js";

export type RootResolverDecorator<Options> = <T extends ReturnTypeFuncValue>(
  typeFunc: ReturnTypeFunc<T>,
  options?: WithComplexity<Options, ResolvedValue<NoInfer<T>>>,
) => MethodDecorator;
