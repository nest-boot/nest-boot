import type { IdEntity } from "./id-entity.interface.js";

/** Options for configuring an {@link EntityService} instance. */
export interface EntityServiceOptions<Entity extends IdEntity> {
  /** Entity property key used for soft-delete timestamps (defaults to `"deletedAt"`). */
  softDeleteKey?: keyof Entity;
}
