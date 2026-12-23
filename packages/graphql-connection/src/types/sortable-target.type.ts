import type { FieldType } from "mikro-orm-filter-query-schema";

import type { OrderFieldValue } from "./order-field-value.type.js";

/**
 * Only sortable fields need to match the column's cursor type.
 * @template Entity - The entity being sorted
 * @template Type - The declared cursor type
 * @template Key - The option that identifies the entity property
 * @internal
 */
export type SortableTarget<
  Entity,
  Type extends FieldType,
  Key extends "field" | "replacement",
> =
  | { sortable?: false }
  | ({ sortable?: boolean } & Record<Key, OrderFieldValue<Entity, Type>>);
