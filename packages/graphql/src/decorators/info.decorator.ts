import { PipeTransform, Type } from "@nestjs/common";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { createGqlPipesParamDecorator } from "../utils/create-gql-pipes-param-decorator.util.js";

/**
 * Resolver method parameter decorator. Extracts the `Info`
 * object from the underlying platform and populates the decorated
 * parameter with the value of `Info`.
 * @param pipes Pipes applied to the selected value.
 * @returns Parameter decorator binding resolver execution info.
 */
export function Info(...pipes: (Type<PipeTransform> | PipeTransform)[]) {
  return createGqlPipesParamDecorator(GqlParamtype.INFO)(undefined, ...pipes);
}
