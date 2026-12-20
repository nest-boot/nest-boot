import type { EntityCtor } from "@mikro-orm/core";

import type { EntityPrimaryKey } from "../interfaces/entity-primary-key.interface.js";

/** Looks up a connection-specific primary key type for a referenced entity. */
export type PrimaryKeyResolver = (
  target: EntityCtor<object>,
) => EntityPrimaryKey["type"] | undefined;
