import { ParamData } from "@nestjs/common";
import { ParamsFactory } from "@nestjs/core/helpers/external-context-creator.js";

import { GQL_PARAM_INDEX } from "../graphql.constants.js";
import { normalizeResolverArgs } from "../utils/normalize-resolver-args.util.js";

export class GqlParamsFactory implements ParamsFactory {
  exchangeKeyForValue(type: number, data: ParamData | undefined, args: any) {
    if (!args) {
      return null;
    }

    args = normalizeResolverArgs(args);

    switch (type) {
      case GQL_PARAM_INDEX.ROOT:
        return args[0];
      case GQL_PARAM_INDEX.ARGS:
        if (!data || !args[1]) {
          return args[1];
        }
        // An argument the client left out is missing from the arguments
        // object, so it must not resolve to a member of "Object.prototype"
        // (e.g., "constructor" or "toString")
        return !Object.prototype.hasOwnProperty.call(args[1], data as string) &&
          (data as string) in Object.prototype
          ? undefined
          : args[1][data as string];
      case GQL_PARAM_INDEX.CONTEXT:
        return data && args[2] ? args[2][data as string] : args[2];
      case GQL_PARAM_INDEX.INFO:
        return data && args[3] ? args[3][data as string] : args[3];
      default:
        return null;
    }
  }
}
