import type { EntityCtor } from "@mikro-orm/core";

import type { PrimaryKeyType } from "./primary-key-type.type.js";

/** Looks up a mapped primary key type for a referenced entity. */
export type PrimaryKeyTypeResolver = (
  target: EntityCtor<object>,
) => PrimaryKeyType;
