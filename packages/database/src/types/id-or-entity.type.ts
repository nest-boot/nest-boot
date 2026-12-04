import type { BaseEntity } from "../entities/base.entity.js";

/** Accepts either a BaseEntity ID string or the entity instance itself. */
export type IdOrEntity<Entity extends BaseEntity> = string | Entity;
