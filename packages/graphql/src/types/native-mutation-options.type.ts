import type { MutationOptions as NestMutationOptions } from "#engine/graphql/index.js";

export type NativeMutationOptions<T = any> = NestMutationOptions<T> & {
  /** Base cost of executing this mutation. Defaults to 10. */
  mutationComplexity?: number;
};
