import type { FromEntityType } from "@mikro-orm/core";

import type { BaseEntity } from "../entities/base.entity.js";
import type { LoadableScalar } from "./loadable-scalar.type.js";

/** Scalar entity properties eligible for repository lookups. */
export type LoadablePropertyKey<Entity extends BaseEntity> =
  | "id"
  | {
      [K in Exclude<keyof FromEntityType<Entity> & string, "id">]: NonNullable<
        FromEntityType<Entity>[K]
      > extends LoadableScalar
        ? K
        : never;
    }[Exclude<keyof FromEntityType<Entity> & string, "id">];
