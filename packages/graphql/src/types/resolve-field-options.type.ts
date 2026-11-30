import type { ResolveFieldOptions as NestResolveFieldOptions } from "@nestjs/graphql";

import type { WithComplexity } from "./with-complexity.type.js";

export type ResolveFieldOptions<T = any, Result = unknown> = WithComplexity<
  NestResolveFieldOptions<T>,
  Result
>;
