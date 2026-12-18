import { PipeTransform, Type } from "@nestjs/common";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import type { ParamData } from "../types/param-data.type.js";
import type { ParamsMetadata } from "../types/params-metadata.type.js";

/**
 * @param args Arguments supplied to the resolver.
 * @param paramtype Kind of argument to inject.
 * @param index Parameter position.
 * @param data Property selected by the decorator.
 * @param pipes Pipes applied to the selected value.
 * @returns Parameter metadata including the new binding.
 */
export function assignMetadata(
  args: ParamsMetadata,
  paramtype: GqlParamtype,
  index: number,
  data?: ParamData,
  ...pipes: (Type<PipeTransform> | PipeTransform)[]
) {
  return {
    ...args,
    [`${paramtype}:${index}`]: {
      index,
      data,
      pipes,
    },
  };
}
