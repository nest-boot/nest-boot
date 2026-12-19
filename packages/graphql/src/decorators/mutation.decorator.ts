import { Resolver } from "../enums/resolver.enum.js";
import type { MutationOptions } from "../types/mutation-options.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { createRootResolverDecorator } from "../utils/create-root-resolver-decorator.util.js";

export const Mutation: RootResolverDecorator<MutationOptions> = (
  typeFunc: ReturnTypeFunc,
  options: MutationOptions = {},
): MethodDecorator =>
  createRootResolverDecorator(Resolver.MUTATION, typeFunc, options);
