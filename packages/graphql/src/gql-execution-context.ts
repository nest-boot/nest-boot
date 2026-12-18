/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- Preserve the typed getters of Nest ArgumentsHost. */
import { ExecutionContext } from "@nestjs/common";

import { GqlArgumentsHost } from "./gql-arguments-host.js";
import type { GqlContextType } from "./types/gql-context-type.type.js";
import { normalizeResolverArgs } from "./utils/normalize-resolver-args.util.js";

export class GqlExecutionContext extends GqlArgumentsHost {
  static override create(context: ExecutionContext): GqlExecutionContext {
    const type = context.getType();
    const gqlContext = new GqlExecutionContext(
      normalizeResolverArgs(context.getArgs()),
      context.getClass(),
      context.getHandler(),
    );
    gqlContext.setType(type);
    return gqlContext;
  }

  getType<TContext extends string = GqlContextType>(): TContext {
    return super.getType();
  }
}
