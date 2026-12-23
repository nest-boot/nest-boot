import { EntitySchema, UuidType } from "@mikro-orm/core";
import * as fc from "fast-check";

import { normalizeUuid } from "./normalize-uuid.util.js";

const native = { columnTypes: ["uuid"] };
const mapped = { ...native, customType: new UuidType() };

it("maps mixed-case standard UUIDs to one stable key", async () => {
  await fc.assert(
    fc.property(
      fc.uuid({ version: 7 }),
      fc.integer({ min: 0, max: 36 }),
      (id, cut) => {
        const input = id.slice(0, cut).toUpperCase() + id.slice(cut);
        return (
          normalizeUuid(input, native) === id &&
          normalizeUuid(input, mapped) === id &&
          normalizeUuid(normalizeUuid(input, mapped), mapped) === id
        );
      },
    ),
    { seed: 27, numRuns: 100 },
  );
});

it("leaves text, custom mappings, absent metadata and nonstandard values alone", () => {
  class CustomUuid extends UuidType {}
  const id = "019ABCDe-1234-7000-8000-123456789ABC";
  const undiscovered = new EntitySchema({
    name: "Item",
    properties: { id: { primary: true, type: "uuid" } },
  }).init().meta;
  for (const prop of [
    undefined,
    undiscovered.properties.id,
    { columnTypes: ["text"] },
    { ...native, customType: new CustomUuid() },
  ]) {
    expect(normalizeUuid(id, prop)).toBeUndefined();
  }
  for (const value of [id.replaceAll("-", ""), `{${id}}`, null, 1, "invalid"]) {
    expect(normalizeUuid(value, mapped)).toBeUndefined();
  }
});
