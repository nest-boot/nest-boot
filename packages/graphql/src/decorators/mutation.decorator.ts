import { applyDecorators } from "@nestjs/common";

import {
  Extensions,
  Mutation as NestMutation,
  type ReturnTypeFunc,
} from "#engine/graphql/index.js";

import type { NativeMutationOptions } from "../types/native-mutation-options.type.js";
import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { rootFieldWithDefaultComplexity } from "../utils/root-field-with-default-complexity.util.js";

export const Mutation: RootResolverDecorator<NativeMutationOptions> = (
  typeFunc: ReturnTypeFunc,
  options?: NativeMutationOptions,
) => {
  const { mutationComplexity, ...fieldOptions } = options ?? {};
  const decorator = rootFieldWithDefaultComplexity(
    NestMutation,
    typeFunc,
    fieldOptions,
  );
  return mutationComplexity === undefined
    ? decorator
    : applyDecorators(decorator, Extensions({ mutationComplexity }));
};
