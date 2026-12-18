import type { FieldOptionsExtractor } from "./field-options-extractor.type.js";
import type { ReturnTypeFuncValue } from "./return-type-func-value.type.js";

export type ResolvedValue<T extends ReturnTypeFuncValue> =
  FieldOptionsExtractor<T>["defaultValue"];
