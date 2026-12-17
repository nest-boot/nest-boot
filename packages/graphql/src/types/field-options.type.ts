import type { FieldOptions as NestFieldOptions } from "#engine/graphql/index.js";

import type { WithComplexity } from "./with-complexity.type.js";

export type FieldOptions<T = any, Result = unknown> = WithComplexity<
  NestFieldOptions<T>,
  Result
>;
