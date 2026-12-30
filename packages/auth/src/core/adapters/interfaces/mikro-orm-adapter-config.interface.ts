import type { MikroORM } from "@mikro-orm/core";
import type { DBAdapterDebugLogOption } from "better-auth/adapters";

import { authEntityMap } from "../../constants/auth-entity-map.constants.js";

export interface MikroOrmAdapterConfig {
  /** Check provider constraints before creating a record. */
  beforeCreate?: (model: string, data: unknown) => Promise<void>;
  /** The MikroORM instance. */
  orm: MikroORM;
  /** The entities to use for the adapter. */
  entities?: typeof authEntityMap;
  /** Role applied when Better Auth creates a user without an explicit role. */
  defaultUserRole?: string;
  /** Helps you debug issues with the adapter. */
  debugLogs?: DBAdapterDebugLogOption;
}
