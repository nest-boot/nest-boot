import type { OrderDirection } from "../enums/index.js";
import { OrderFieldValue } from "../types/order-field-value.type.js";

/**
 * Specifies the ordering for a connection query.
 * @template T - The entity type being ordered
 * @template Field - Sort properties registered by the connection.
 * @example
 * ```typescript
 * const order: OrderInterface<User> = {
 *   field: "createdAt",
 *   direction: OrderDirection.DESC,
 * };
 * ```
 */
export interface OrderInterface<
  T,
  Field extends OrderFieldValue<T> = OrderFieldValue<T>,
> {
  /**
   * The entity field path to order by after GraphQL enum coercion, e.g., "createdAt".
   */
  field: Field;

  /**
   * The direction to order (ASC or DESC).
   */
  direction: OrderDirection;
}
