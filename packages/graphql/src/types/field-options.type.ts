import type { FieldOptions as NestFieldOptions } from "@nestjs/graphql";

import type { WithComplexity } from "./with-complexity.type.js";

export type FieldOptions<T = any, Result = unknown> = WithComplexity<
  NestFieldOptions<T>,
  Result
>;
