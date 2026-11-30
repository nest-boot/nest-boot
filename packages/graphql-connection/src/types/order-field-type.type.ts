import type { OrderFieldKey } from "./order-field-key.type.js";
import type { OrderFieldValue } from "./order-field-value.type.js";

/**
 * A record mapping order field keys to their actual field paths.
 *
 * Used to create the GraphQL enum for sortable fields.
 * @template T - The entity type
 */
export type OrderFieldType<T> = Record<OrderFieldKey<T>, OrderFieldValue<T>>;
