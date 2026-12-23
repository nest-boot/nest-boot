import type { RawQueryFragment } from "@mikro-orm/core";
import type {
  FieldType,
  ReplacementCallbackArgs,
  ValueType,
} from "mikro-orm-filter-query-schema";

type Operand<Type extends FieldType> = ValueType<Type> | RawQueryFragment;

/**
 * Temporal callback operands may contain PostgreSQL relative dates.
 * @template Type - Declared connection field type.
 */
export interface ConnectionReplacementArgs<Type extends FieldType> extends Omit<
  ReplacementCallbackArgs<Type>,
  "value"
> {
  /** A normalized comparison operand or list of operands. */
  value: Type extends "date" | "datetime"
    ? Operand<Type> | (Operand<Type> | null)[] | null
    : ReplacementCallbackArgs<Type>["value"];
}
