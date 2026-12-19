import { Resolver } from "../enums/resolver.enum.js";
import type { MutationOptions } from "../types/mutation-options.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { createRootResolverDecorator } from "../utils/create-root-resolver-decorator.util.js";
import { Extensions } from "./extensions.decorator.js";

export const Mutation: RootResolverDecorator<MutationOptions> = (
  typeFunc: ReturnTypeFunc,
  options: MutationOptions = {},
): MethodDecorator => {
  const register = createRootResolverDecorator(
    Resolver.MUTATION,
    typeFunc,
    options,
  );
  return (target, key, descriptor) => {
    register(target, key, descriptor);
    if (options.mutationComplexity !== undefined) {
      Extensions({ mutationComplexity: options.mutationComplexity })(
        target,
        key,
      );
    }
  };
};
