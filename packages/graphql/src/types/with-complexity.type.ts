import type { Complexity } from "../decorators/complexity.decorator.js";

export type WithComplexity<Options, Result> = Options extends unknown
  ? Omit<Options, "complexity"> & {
      complexity?: Complexity<Result>;
    }
  : never;
