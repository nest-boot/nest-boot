import type { QueryOptions as NestQueryOptions } from "#engine/graphql/index.js";

import type { WithComplexity } from "./with-complexity.type.js";

export type QueryOptions<T = any, Result = unknown> = WithComplexity<
  NestQueryOptions<T>,
  Result
>;
