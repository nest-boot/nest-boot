import { PipeTransform, Type } from "@nestjs/common";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { createGqlPipesParamDecorator } from "../utils/create-gql-pipes-param-decorator.util.js";

/**
 * Resolver method parameter decorator. Extracts the `Context`
 * object from the underlying platform and populates the decorated
 * parameter with the value of `Context`.
 * @param property Property to extract or the first pipe.
 * @param pipes Pipes applied to the selected value.
 * @returns Parameter decorator binding the context or a property.
 */
export function Context(
  property?: string | (Type<PipeTransform> | PipeTransform),
  ...pipes: (Type<PipeTransform> | PipeTransform)[]
): ParameterDecorator {
  return createGqlPipesParamDecorator(GqlParamtype.CONTEXT)(property, ...pipes);
}
