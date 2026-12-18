import type { BaseTypeOptions } from "./base-type-options.type.js";

export type TypeOptions<T = any> = BaseTypeOptions<T> & {
  isArray?: boolean;
  arrayDepth?: number;
};
