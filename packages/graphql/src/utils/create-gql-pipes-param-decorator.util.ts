import { PipeTransform, Type } from "@nestjs/common";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { addPipesMetadata } from "./add-pipes-metadata.util.js";

export const createGqlPipesParamDecorator =
  (paramtype: GqlParamtype) =>
  (
    data?: any,
    ...pipes: (Type<PipeTransform> | PipeTransform)[]
  ): ParameterDecorator =>
  (target, key, index) => {
    if (key === undefined) {
      return;
    }
    addPipesMetadata(paramtype, data, pipes, target, key, index);
  };
