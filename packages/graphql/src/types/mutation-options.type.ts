import type { NativeMutationOptions } from "./native-mutation-options.type.js";
import type { WithComplexity } from "./with-complexity.type.js";

export type MutationOptions<T = any, Result = unknown> = WithComplexity<
  NativeMutationOptions<T>,
  Result
>;
