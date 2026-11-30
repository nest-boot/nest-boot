import type { JsonValue } from "../types/json-value.type.js";
import { changesSchema } from "./custom-field-changes.schema.js";
import { customFieldValueSchemas } from "./custom-field-scalar.schema.js";

it("allows every required definition to be supplied in one owner write", () => {
  const changes = Array.from({ length: 129 }, (_, index) => ({
    key: `field_${String(index)}`,
    value: index,
  }));
  expect(changesSchema.parse(changes)).toHaveLength(129);
});

it("counts JSON containers from the field value and rejects the seventeenth level", () => {
  let value: JsonValue = {};
  for (let depth = 2; depth <= 16; depth++) {
    value = depth % 2 === 0 ? [value] : { child: value };
  }

  expect(customFieldValueSchemas.json.parse(value)).toEqual(value);
  expect(changesSchema.parse([{ key: "data", value }])[0].value).toEqual(value);

  for (const tooDeep of [[value], { child: value }]) {
    const error = "JSON nesting exceeds 16 levels";
    expect(() => customFieldValueSchemas.json.parse(tooDeep)).toThrow(error);
    expect(() =>
      changesSchema.parse([{ key: "data", value: tooDeep }]),
    ).toThrow(error);
  }
});
