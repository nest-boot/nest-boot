import type { NullableList } from "./nullable-list.type.js";

interface NonNullableBaseType<T = any> {
  /**
   * Determines whether field/argument/etc is nullable.
   */
  nullable?: false | NullableList;
  /**
   * Default value.
   */
  defaultValue?: T;
}

interface NullableBaseType<T = any> {
  /**
   * Determines whether field/argument/etc is nullable.
   */
  nullable: true;
  /**
   * Default value.
   */
  defaultValue?: T | null;
}

export type BaseTypeOptions<T = any> =
  | NonNullableBaseType<T>
  | NullableBaseType<T>;
