import { applyDecorators } from "@nestjs/common";

import {
  ResolveField as NestResolveField,
  type ResolveFieldOptions as NestResolveFieldOptions,
  type ReturnTypeFunc,
  type ReturnTypeFuncValue,
} from "#engine/graphql/index.js";

import type { ResolveFieldOptions } from "../types/resolve-field-options.type.js";
import type { ResolvedValue } from "../types/resolved-value.type.js";
import { defaultComplexityForField } from "../utils/default-complexity-for-field.util.js";

interface ResolveFieldDecorator {
  (options?: ResolveFieldOptions): MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    typeFunc: ReturnTypeFunc<T>,
    options?: ResolveFieldOptions<any, ResolvedValue<NoInfer<T>>>,
  ): MethodDecorator;
  (name?: string, options?: ResolveFieldOptions): MethodDecorator;
  <T extends ReturnTypeFuncValue>(
    name: string | undefined,
    typeFunc?: ReturnTypeFunc<T>,
    options?: ResolveFieldOptions<any, ResolvedValue<NoInfer<T>>>,
  ): MethodDecorator;
}

export const ResolveField: ResolveFieldDecorator = (
  nameOrTypeOrOptions?: string | ReturnTypeFunc | NestResolveFieldOptions,
  typeOrOptions?: ReturnTypeFunc | NestResolveFieldOptions,
  options?: NestResolveFieldOptions,
) => {
  const typeFn =
    typeof nameOrTypeOrOptions === "function"
      ? nameOrTypeOrOptions
      : typeof nameOrTypeOrOptions === "string" &&
          typeof typeOrOptions === "function"
        ? typeOrOptions
        : undefined;
  const decorator: MethodDecorator = Reflect.apply(
    NestResolveField,
    undefined,
    [nameOrTypeOrOptions, typeOrOptions, options],
  );
  return applyDecorators(decorator, defaultComplexityForField(typeFn));
};
