import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import type { WithCustomFields } from "../interfaces/with-custom-fields.interface.js";
import type { JsonValue } from "../types/json-value.type.js";

/**
 * Extends a MikroORM entity with a definition-ID keyed JSON document.
 * @param base - Optional entity superclass, including another mixin.
 * @returns An abstract mapped superclass.
 */
export function mixinCustomFields<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(base?: TBase): EntityCtor<InstanceType<TBase> & WithCustomFields> {
  const schema = defineEntity({
    name: base ? `${base.name}WithCustomFields` : "CustomFieldOwner",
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
  return schema.class as EntityCtor<InstanceType<TBase> & WithCustomFields>;
}
