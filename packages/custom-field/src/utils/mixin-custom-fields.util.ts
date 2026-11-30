import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import type { JSONType } from "zod";

import type { WithCustomFields } from "../interfaces/with-custom-fields.interface.js";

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
        .$type<Record<string, JSONType>>()
        .defaultRaw("'{}'::jsonb")
        .onCreate(() => ({})),
    },
    indexes: [{ properties: ["customFields"], type: "gin" }],
  });
  schema.setClass(schema.class);
  return schema.class as EntityCtor<InstanceType<TBase> & WithCustomFields>;
}
