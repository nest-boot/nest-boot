import type { BaseEntity } from "@nest-boot/database";

import { createConnection } from "../utils/create-connection.util.js";
import type { OrderFieldValue } from "./order-field-value.type.js";

export type GeneratedConnection<
  Entity extends BaseEntity,
  Field extends OrderFieldValue<Entity> = OrderFieldValue<Entity>,
> = ReturnType<typeof createConnection<Entity, Field>>;
