import type { EntityClass, EntityCtor } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";

/** Concrete or abstract {@link BaseEntity} class target accepted by {@link Repository}. */
export type RepositoryEntity<Entity extends BaseEntity = any> =
  | EntityClass<Entity>
  | EntityCtor<Entity>;
