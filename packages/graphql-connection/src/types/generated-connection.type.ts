import type { BaseEntity } from "@nest-boot/database";

import { createConnection } from "../utils/create-connection.util.js";

export type GeneratedConnection<Entity extends BaseEntity> = ReturnType<
  typeof createConnection<Entity>
>;
