import type { ReturnTypeFuncValue } from "./return-type-func-value.type.js";

export type ReturnTypeFunc<T extends ReturnTypeFuncValue = any> = (
  returns?: undefined,
) => T;
