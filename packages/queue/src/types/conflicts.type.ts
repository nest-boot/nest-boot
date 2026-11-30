import type { ProcessMethodName } from "./process-method-name.type.js";

export type Conflicts<Names extends string, N extends Names> = {
  [Other in Exclude<
    Names,
    N
  >]: ProcessMethodName<Other> extends ProcessMethodName<N> ? Other : never;
}[Exclude<Names, N>];
