import {
  Query as NestQuery,
  type QueryOptions as NestQueryOptions,
  type ReturnTypeFunc,
} from "#engine/graphql/index.js";

import type { RootResolverDecorator } from "../types/root-resolver-decorator.type.js";
import { rootFieldWithDefaultComplexity } from "../utils/root-field-with-default-complexity.util.js";

export const Query: RootResolverDecorator<NestQueryOptions> = (
  typeFunc: ReturnTypeFunc,
  options?: NestQueryOptions,
) => rootFieldWithDefaultComplexity(NestQuery, typeFunc, options);
