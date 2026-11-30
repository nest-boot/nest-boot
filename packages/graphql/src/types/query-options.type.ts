import type { QueryOptions as NestQueryOptions } from "@nestjs/graphql";

import type { WithComplexity } from "./with-complexity.type.js";

export type QueryOptions<T = any, Result = unknown> = WithComplexity<
  NestQueryOptions<T>,
  Result
>;
