import type { EntityManager } from "@mikro-orm/core";

import { authEntityMap } from "../../constants/auth-entity-map.constants.js";
import type { MikroOrmAdapterConfig } from "./mikro-orm-adapter-config.interface.js";

export interface CreateCustomAdapterOptions {
  beforeCreate?: MikroOrmAdapterConfig["beforeCreate"];
  /** Role applied to user entities when Better Auth omits one. */
  defaultUserRole?: string;
  em: EntityManager;
  entities: typeof authEntityMap;
  inTransaction?: boolean;
}
