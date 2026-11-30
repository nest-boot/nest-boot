import type { ComplexityCallback } from "./complexity-callback.type.js";

export type WithComplexity<Options, Result> = Options extends unknown
  ? Omit<Options, "complexity"> & {
      complexity?: number | ComplexityCallback<Result>;
    }
  : never;
