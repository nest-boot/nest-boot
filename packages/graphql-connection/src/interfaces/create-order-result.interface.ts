import type { Type } from "@nestjs/common";

import type { OrderFieldType, OrderInterface } from "./index.js";

/**
 * The result of creating order types.
 * @template Entity - The entity type for ordering
 */
export interface CreateOrderResult<Entity extends object> {
  /**
   * The Order input type class.
   */
  Order: Type<OrderInterface<Entity>>;

  /**
   * The OrderField enum object mapping field keys to paths.
   */
  OrderField: OrderFieldType<Entity>;
}
