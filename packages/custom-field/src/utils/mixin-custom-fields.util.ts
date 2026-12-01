import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";

import type { WithCustomFields } from "../interfaces/with-custom-fields.interface.js";
import type { JsonValue } from "../types/json-value.type.js";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Extends a `BaseEntity` subclass with a definition-ID keyed JSON document.
 * @param base - The `BaseEntity` subclass to extend.
 * @returns An abstract mapped superclass.
 */
export function mixinCustomFields<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithCustomFields> {
  if (
    typeof base !== "function" ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      "mixinCustomFields requires a base class extending BaseEntity",
    );
  }

  const cached = mixinCache.get(base);
  if (cached) {
    return cached as EntityCtor<InstanceType<TBase> & WithCustomFields>;
  }

  const schema = defineEntity({
    name: `${base.name}WithCustomFields`,
    abstract: true,
    extends: base,
    properties: {
      customFields: p
        .json()
        .$type<Record<string, JsonValue>>()
        .defaultRaw("'{}'::jsonb")
        .onCreate(() => ({})),
    },
    indexes: [{ properties: ["customFields"], type: "gin" }],
  });
  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  const created = schema.class as EntityCtor<
    InstanceType<TBase> & WithCustomFields
  >;
  mixinCache.set(base, created);
  return created;
}
