import type { ReturnTypeFunc } from "./return-type-func.type.js";
import type { ReturnTypeFuncValue } from "./return-type-func-value.type.js";
import type { WithListSize } from "./with-list-size.type.js";

export type RootResolverDecorator<Options> = <T extends ReturnTypeFuncValue>(
  typeFunc: ReturnTypeFunc<T>,
  options?: WithListSize<Options, T>,
) => MethodDecorator;
