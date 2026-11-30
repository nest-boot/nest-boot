import type { EntityManager } from "@mikro-orm/core";

import { authEntityMap } from "../../../entities/auth-entity-map.js";

export interface CreateCustomAdapterOptions {
  /** Role applied to user entities when Better Auth omits one. */
  defaultUserRole?: string;
  em: EntityManager;
  entities: typeof authEntityMap;
  inTransaction?: boolean;
}
