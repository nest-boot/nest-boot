import { Resolver } from "../enums/resolver.enum.js";
import type { QueryOptions } from "../types/query-options.type.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { createRootResolverDecorator } from "../utils/create-root-resolver-decorator.util.js";

export const Mutation: RootResolverDecorator<QueryOptions> = (
  typeFunc: ReturnTypeFunc,
  options: QueryOptions = {},
): MethodDecorator =>
  createRootResolverDecorator(Resolver.MUTATION, typeFunc, options);
