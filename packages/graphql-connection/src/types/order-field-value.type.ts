import type { FieldType } from "mikro-orm-filter-query-schema";

interface Scalar {
  string: string;
  number: number;
  boolean: boolean;
  date: string;
  datetime: Date;
}

/**
 * Direct entity keys compatible with a scalar cursor.
 * @template T - The entity type
 * @template Type - The cursor type
 */
export type OrderFieldValue<T, Type extends FieldType = FieldType> = string &
  keyof {
    [K in keyof T as NonNullable<T[K]> extends Scalar[Type] ? K : never]: T[K];
  };
