import { PipeTransform, Type } from "@nestjs/common";
import { isNil, isString } from "@nestjs/common/utils/shared.utils.js";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { PARAM_ARGS_METADATA } from "../graphql.constants.js";

export const addPipesMetadata = (
  paramtype: GqlParamtype,
  data: any,
  pipes: (Type<PipeTransform> | PipeTransform)[],
  target: Record<string, any>,
  key: string | symbol,
  index: number,
) => {
  const args = getParamArgsMetadata(target, key, index);
  const hasParamData = isNil(data) || isString(data);
  const paramData = hasParamData ? (data ?? undefined) : undefined;
  const paramPipes = hasParamData ? pipes : [data, ...pipes];

  Reflect.defineMetadata(
    PARAM_ARGS_METADATA,
    assignMetadata(args, paramtype, index, paramData, ...paramPipes),
    target.constructor,
    key,
  );
};

import { assignMetadata } from "./assign-metadata.util.js";
import { getParamArgsMetadata } from "./get-param-args-metadata.util.js";
