import type { ResolveFieldOptions as NestResolveFieldOptions } from "#engine/graphql/index.js";

import type { WithComplexity } from "./with-complexity.type.js";

export type ResolveFieldOptions<T = any, Result = unknown> = WithComplexity<
  NestResolveFieldOptions<T>,
  Result
>;
