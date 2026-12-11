import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";

import { HasCustomFields } from "../interfaces/has-custom-fields.interface.js";
import type { JsonValue } from "../types/json-value.type.js";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds custom field storage and the GraphQL interface to a `BaseEntity` subclass.
 * @param base - The `BaseEntity` subclass to extend.
 * @returns An abstract mapped superclass.
 */
export function mixinCustomFields<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & HasCustomFields> {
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
    return cached as EntityCtor<InstanceType<TBase> & HasCustomFields>;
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
  ObjectType({ isAbstract: true, implements: () => [HasCustomFields] })(
    schema.class,
  );

  const created = schema.class as EntityCtor<
    InstanceType<TBase> & HasCustomFields
  >;
  mixinCache.set(base, created);
  return created;
}
