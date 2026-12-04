import type { FromEntityType } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";

type LoadableScalar = string | number | bigint | boolean | Date;

/** Scalar non-`id` property keys on `Entity` eligible for `mixinLoadBy`. */
export type LoadablePropertyKey<Entity extends BaseEntity> = {
  [K in Exclude<keyof FromEntityType<Entity> & string, "id">]: NonNullable<
    FromEntityType<Entity>[K]
  > extends LoadableScalar
    ? K
    : never;
}[Exclude<keyof FromEntityType<Entity> & string, "id">];
