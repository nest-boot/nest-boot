import type { EntityClass, EntityCtor, EntitySchema } from "@mikro-orm/core";

/** Entity class or schema target accepted by {@link Repository}. */
export type RepositoryEntity<Entity extends object = any> =
  | EntityClass<Entity>
  | EntityCtor<Entity>
  | EntitySchema<Entity, any, any>;
