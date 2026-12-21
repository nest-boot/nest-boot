import * as fc from "fast-check";

import { changeSchema, changesSchema } from "./custom-field-changes.schema.js";

it("allows every required definition to be supplied in one owner write", () => {
  const changes = Array.from({ length: 129 }, (_, index) => ({
    key: `field_${String(index)}`,
    value: String(index),
  }));
  expect(changesSchema.parse(changes)).toHaveLength(129);
});

it("treats any string as a definition ID and requires exactly one selector", async () => {
  await fc.assert(
    fc.property(
      fc.string({ unit: "binary", maxLength: 64 }),
      (definitionId) => {
        const change = { definitionId, value: null };
        expect(changesSchema.parse([change])).toStrictEqual([change]);
        expect(
          changesSchema.safeParse([{ ...change, key: "field" }]).success,
        ).toBe(false);
        expect(
          changesSchema.safeParse([{ ...change, definitionId: null }]).success,
        ).toBe(false);
        expect(
          changesSchema.safeParse([{ ...change, definitionId: [definitionId] }])
            .success,
        ).toBe(false);
      },
    ),
  );
});

it("explains how to identify a field when both selectors are missing", () => {
  expect(() => changesSchema.parse([{ value: null }])).toThrow(
    "Supply either key or definitionId",
  );
});

it("documents the null value used to clear a field", () => {
  expect(changeSchema.shape.value.description).toContain("null to clear");
  expect(changeSchema.parse({ key: "priority", value: null }).value).toBeNull();
});
