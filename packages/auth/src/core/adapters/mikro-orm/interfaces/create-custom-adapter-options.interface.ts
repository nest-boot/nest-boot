import type { EntityManager } from "@mikro-orm/core";

import { authEntityMap } from "../../../constants/auth-entity-map.constants.js";

export interface CreateCustomAdapterOptions {
  /** Role applied to user entities when Better Auth omits one. */
  defaultUserRole?: string;
  em: EntityManager;
  entities: typeof authEntityMap;
  inTransaction?: boolean;
}
