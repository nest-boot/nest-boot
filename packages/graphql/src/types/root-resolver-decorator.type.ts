import type { ResolvedValue } from "./resolved-value.type.js";
import type { ReturnTypeFunc } from "./return-type-func.type.js";
import type { ReturnTypeFuncValue } from "./return-type-func-value.type.js";
import type { WithComplexity } from "./with-complexity.type.js";

export type RootResolverDecorator<Options> = <T extends ReturnTypeFuncValue>(
  typeFunc: ReturnTypeFunc<T>,
  options?: WithComplexity<Options, ResolvedValue<NoInfer<T>>>,
) => MethodDecorator;
