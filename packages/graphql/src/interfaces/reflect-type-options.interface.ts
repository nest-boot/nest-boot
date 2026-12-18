import type { ReturnTypeFunc } from "../types/return-type-func.type.js";
import type { TypeOptions } from "../types/type-options.type.js";

export interface ReflectTypeOptions {
  metadataKey: "design:type" | "design:returntype" | "design:paramtypes";
  prototype: object;
  propertyKey: string;
  explicitTypeFn?: ReturnTypeFunc;
  typeOptions?: TypeOptions;
  index?: number;
}
