import {
  Query as NestQuery,
  type QueryOptions as NestQueryOptions,
  type ReturnTypeFunc,
} from "#engine/graphql/index.js";

import type { RootResolverDecorator } from "../interfaces/root-resolver-decorator.interface.js";
import { rootFieldWithDefaultComplexity } from "../utils/root-field-with-default-complexity.util.js";

export const Query: RootResolverDecorator<NestQueryOptions> = (
  nameOrType?: string | ReturnTypeFunc,
  options?: NestQueryOptions,
) => rootFieldWithDefaultComplexity(NestQuery, nameOrType, options);
