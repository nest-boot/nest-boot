/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- Preserve the typed getters of Nest ArgumentsHost. */
import { ArgumentsHost } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";

import type { GraphQLArgumentsHost } from "./interfaces/graphql-arguments-host.interface.js";
import type { GqlContextType } from "./types/gql-context-type.type.js";
import { normalizeResolverArgs } from "./utils/normalize-resolver-args.util.js";

export class GqlArgumentsHost
  extends ExecutionContextHost
  implements GraphQLArgumentsHost
{
  static create(context: ArgumentsHost): GqlArgumentsHost {
    const type = context.getType<GqlContextType>();
    // Reference and "resolveType" resolvers get no "args" argument: align the
    // positions with those of a field resolver (as "GqlExecutionContext" does)
    const gqlContext = new GqlArgumentsHost(
      type === "graphql"
        ? normalizeResolverArgs(context.getArgs())
        : context.getArgs(),
    );
    gqlContext.setType(type);
    return gqlContext;
  }

  getRoot<T = any>(): T {
    return this.getArgByIndex(0);
  }

  getArgs<T = any>(): T {
    return this.getArgByIndex(1);
  }

  getContext<T = any>(): T {
    return this.getArgByIndex(2);
  }

  getInfo<T = any>(): T {
    return this.getArgByIndex(3);
  }
}
