import * as fc from "fast-check";

import { fixtureId } from "../../test/fixture-id.js";
import { decodeCursor } from "./decode-cursor.util.js";
import { encodeCursor } from "./encode-cursor.util.js";

describe("pagination cursors", () => {
  const id = fixtureId(1);
  const createdAt = "2026-11-29T00:00:00.000Z";

  it.each(["Order_AbC", "9007199254740993", ""])(
    "preserves string ID %j for every cursor order",
    (key) => {
      const position = { id: key };
      expect(decodeCursor(encodeCursor(position))).toEqual(position);
      const sorted = { id: key, value: createdAt };
      expect(decodeCursor(encodeCursor(sorted), "createdAt")).toEqual(sorted);
      expect(decodeCursor(encodeCursor(sorted), "title")).toEqual(sorted);
    },
  );

  it("round-trips nullable custom sort values", () => {
    const position = { id, value: null };
    expect(decodeCursor(encodeCursor(position), "title")).toEqual(position);
  });

  it("serializes id first even when the caller supplies value first", () => {
    const cursor = encodeCursor({ value: createdAt, id });
    expect(Buffer.from(cursor, "base64").toString()).toBe(
      JSON.stringify({ id, value: createdAt }),
    );
    expect(decodeCursor(cursor, "createdAt")).toEqual({ id, value: createdAt });
  });

  it.each([
    "not-base64-json",
    Buffer.from(JSON.stringify({ id: 42, value: "name" })).toString("base64"),
    Buffer.from(JSON.stringify({ id })).toString("base64"),
    Buffer.from(JSON.stringify({ id, createdAt })).toString("base64"),
    Buffer.from(JSON.stringify({ id, value: { title: "invalid" } })).toString(
      "base64",
    ),
  ])("rejects malformed or incomplete custom boundaries", (encoded) => {
    expect(() => decodeCursor(encoded, "title")).toThrow(
      expect.objectContaining({
        name: "GraphQLError",
        message: expect.stringContaining("Invalid pagination cursor"),
        extensions: { code: "BAD_USER_INPUT" },
      }),
    );
  });
});

it("preserves the exact string key across every cursor shape", async () => {
  const identifier = fc.oneof(
    fc.string({ unit: "binary", maxLength: 64 }),
    fc.bigInt().map(String),
    fc.uuid().map((id) => id.toUpperCase()),
  );
  await fc.assert(
    fc.property(identifier, (id) => {
      const plain = { id };
      const dated = { id, value: "2026-01-01T00:00:00Z" };
      const custom = { id, value: false };
      expect(decodeCursor(encodeCursor(plain))).toStrictEqual(plain);
      expect(decodeCursor(encodeCursor(plain), "id")).toStrictEqual(plain);
      expect(decodeCursor(encodeCursor(dated), "createdAt")).toStrictEqual(
        dated,
      );
      expect(decodeCursor(encodeCursor(custom), "title")).toStrictEqual(custom);
    }),
  );
});

it.each([
  ["id", { id: 42 }],
  ["id", { id: "A", value: "" }],
  ["createdAt", { id: "A", value: "not a date" }],
  ["createdAt", { id: null, value: "2026-01-01" }],
  ["title", { id: ["a"], value: 0 }],
] as const)("rejects malformed %s cursor payloads", (field, payload) => {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64");
  expect(() => decodeCursor(encoded, field)).toThrow(
    "Invalid pagination cursor for this order. Start from the first page.",
  );
});
