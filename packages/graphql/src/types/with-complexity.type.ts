import type { Complexity } from "./complexity.type.js";

export type WithComplexity<Options, Result> = Options extends unknown
  ? Omit<Options, "complexity"> & {
      complexity?: Complexity<Result>;
    }
  : never;
