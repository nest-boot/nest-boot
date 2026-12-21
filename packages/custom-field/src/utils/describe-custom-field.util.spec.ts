import * as fc from "fast-check";

import type { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { describeCustomField } from "./describe-custom-field.util.js";

const read = (id: string, customFields?: CustomFieldOwner["customFields"]) =>
  describeCustomField(
    { customFields } as CustomFieldOwner,
    { id } as CustomFieldDefinition,
  ).jsonValue;

it.each(Object.getOwnPropertyNames(Object.prototype))(
  "reads %s only when it is stored in the JSON document",
  (id) => {
    expect(read(id, {})).toBeNull();
    expect(read(id, { [id]: false })).toBe(false);
  },
);

it("preserves stored JSON values and returns null for absent fields", async () => {
  expect(read("absent")).toBeNull();
  const scalar = fc.oneof(
    fc.string(),
    fc.integer(),
    fc.boolean(),
    fc.constant(null),
  );
  const json = fc.oneof(
    scalar,
    fc.array(scalar, { maxLength: 8 }),
    fc.dictionary(fc.string(), scalar, { maxKeys: 8 }),
  );
  await fc.assert(
    fc.property(fc.string({ maxLength: 64 }), json, (id, value) => {
      expect(read(id, { [id]: value })).toEqual(value);
      expect(read(id, { [id + "!"]: value })).toBeNull();
    }),
  );
});
