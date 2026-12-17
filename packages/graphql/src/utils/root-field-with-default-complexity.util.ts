import { applyDecorators } from "@nestjs/common";

import {
  Query as NestQuery,
  type QueryOptions as NestQueryOptions,
  type ReturnTypeFunc,
} from "#engine/graphql/index.js";

import { defaultComplexityForField } from "./default-complexity-for-field.util.js";

/**
 * Decorates a root resolver and records its return type for default complexity.
 * @param decorator - The native Nest root field decorator.
 * @param typeFunc - The root field return type function.
 * @param options - The native field options.
 * @returns The decorated root resolver.
 */
export function rootFieldWithDefaultComplexity(
  decorator: typeof NestQuery,
  typeFunc: ReturnTypeFunc,
  options?: NestQueryOptions,
): MethodDecorator {
  return applyDecorators(
    decorator(typeFunc, options),
    defaultComplexityForField(typeFunc),
  );
}
