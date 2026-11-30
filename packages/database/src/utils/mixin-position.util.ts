import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";

import type { Positioned } from "../interfaces/positioned.interface.js";

/**
 * Adds a fractional position to an entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class with the fractional position fields.
 */
export function mixinPosition<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(base?: TBase): EntityCtor<InstanceType<TBase> & Positioned> {
  const schema = defineEntity({
    name: base ? `${base.name}WithPosition` : "Positioned",
    abstract: true,
    extends: base,
    properties: {
      position: p
        .text()
        .collation("C")
        .check((columns) => `${columns.position} ~ '^[!-~]*["-~]$'`),
    },
  });

  schema.setClass(schema.class);
  // MikroORM generates a constructor that extends the supplied base class.
  return schema.class as EntityCtor<InstanceType<TBase> & Positioned>;
}
