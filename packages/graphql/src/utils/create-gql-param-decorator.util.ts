import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { PARAM_ARGS_METADATA } from "../graphql.constants.js";
import type { ParamData } from "../types/param-data.type.js";

export const createGqlParamDecorator = (paramtype: GqlParamtype) => {
  return (data?: ParamData): ParameterDecorator =>
    (target, key, index) => {
      if (key === undefined) {
        return;
      }
      const args = getParamArgsMetadata(target, key, index);
      Reflect.defineMetadata(
        PARAM_ARGS_METADATA,
        assignMetadata(args, paramtype, index, data),
        target.constructor,
        key,
      );
    };
};

import { assignMetadata } from "./assign-metadata.util.js";
import { getParamArgsMetadata } from "./get-param-args-metadata.util.js";
