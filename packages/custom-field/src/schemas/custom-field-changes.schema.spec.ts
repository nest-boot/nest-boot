import { changesSchema } from "./custom-field-changes.schema.js";

it("allows every required definition to be supplied in one owner write", () => {
  const changes = Array.from({ length: 129 }, (_, index) => ({
    key: `field_${String(index)}`,
    value: String(index),
  }));
  expect(changesSchema.parse(changes)).toHaveLength(129);
});
