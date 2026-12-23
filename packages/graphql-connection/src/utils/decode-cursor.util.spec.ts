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
      expect(decodeCursor(encodeCursor(position), { field: "id" })).toEqual(
        position,
      );
      const sorted = { id: key, value: createdAt };
      expect(
        decodeCursor(encodeCursor(sorted), {
          field: "createdAt",
          type: "datetime",
          nonNullable: true,
        }),
      ).toEqual(sorted);
      expect(
        decodeCursor(encodeCursor(sorted), {
          field: "title",
          type: "string",
        }),
      ).toEqual(sorted);
    },
  );

  it("round-trips nullable and untyped custom sort values while enforcing nonNullable", () => {
    const nullPosition = { id, value: null };
    expect(
      decodeCursor(encodeCursor(nullPosition), {
        field: "title",
        type: "string",
        nonNullable: false,
      }),
    ).toEqual(nullPosition);
    expect(() =>
      decodeCursor(encodeCursor(nullPosition), {
        field: "title",
        type: "string",
        nonNullable: true,
      }),
    ).toThrow(
      expect.objectContaining({
        name: "GraphQLError",
        message:
          "Invalid pagination cursor for this order. Start from the first page.",
        extensions: { code: "BAD_USER_INPUT" },
      }),
    );

    for (const value of ["text", 42, false, null]) {
      expect(
        decodeCursor(encodeCursor({ id, value }), { field: "custom" }),
      ).toEqual({ id, value });
    }
  });

  it("accepts UTC, offset and local timestamps for datetime cursors", () => {
    for (const value of [
      "2026-11-29T00:00:00.000Z",
      "2026-11-29T08:00:00+08:00",
      "2026-11-29T00:00:00",
    ]) {
      expect(
        decodeCursor(encodeCursor({ id, value }), {
          field: "updatedAt",
          type: "datetime",
          nonNullable: true,
        }),
      ).toEqual({ id, value });
    }
  });

  it("serializes id first even when the caller supplies value first", () => {
    const cursor = encodeCursor({ value: createdAt, id });
    expect(Buffer.from(cursor, "base64").toString()).toBe(
      JSON.stringify({ id, value: createdAt }),
    );
    expect(
      decodeCursor(cursor, {
        field: "createdAt",
        type: "datetime",
        nonNullable: true,
      }),
    ).toEqual({ id, value: createdAt });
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
    expect(() => decodeCursor(encoded, { field: "title" })).toThrow(
      expect.objectContaining({
        name: "GraphQLError",
        message: expect.stringContaining("Invalid pagination cursor"),
        extensions: { code: "BAD_USER_INPUT" },
      }),
    );
  });

  it.each([
    [{}, { id: 42 }],
    [{}, { id: "A", value: "" }],
    [{ field: "id" }, { id: "A", value: "" }],
    [
      { field: "dueDate", type: "date" },
      { id: "A", value: createdAt },
    ],
    [
      { field: "createdAt", type: "datetime" },
      { id: "A", value: "2027-01-15" },
    ],
    [
      { field: "createdAt", type: "datetime", nonNullable: true },
      { id: "A", value: "not a date" },
    ],
    [
      { field: "updatedAt", type: "datetime", nonNullable: true },
      { id: "A", value: "2026-02-30" },
    ],
    [
      { field: "updatedAt", type: "datetime", nonNullable: true },
      { id: "A", value: "1" },
    ],
    [
      { field: "updatedAt", type: "datetime", nonNullable: true },
      { id: "A", value: null },
    ],
    [
      { field: "createdAt", type: "datetime", nonNullable: true },
      { id: null, value: "2026-01-01" },
    ],
    [
      { field: "title", type: "string", nonNullable: false },
      { id: "A", value: 42 },
    ],
    [
      { field: "title", type: "string", nonNullable: false },
      { id: "A", value: false },
    ],
    [
      { field: "number", type: "number", nonNullable: true },
      { id: "A", value: "42" },
    ],
    [
      { field: "number", type: "number", nonNullable: true },
      { id: "A", value: false },
    ],
    [
      { field: "number", type: "number", nonNullable: true },
      { id: "A", value: null },
    ],
    [
      { field: "enabled", type: "boolean", nonNullable: true },
      { id: "A", value: "true" },
    ],
    [
      { field: "enabled", type: "boolean", nonNullable: true },
      { id: "A", value: 1 },
    ],
    [
      { field: "enabled", type: "boolean", nonNullable: true },
      { id: "A", value: null },
    ],
    [{ field: "title" }, { id: ["a"], value: 0 }],
  ] as const)(
    "rejects mismatched cursor payload %o for options %o",
    (options, payload) => {
      const encoded = Buffer.from(JSON.stringify(payload)).toString("base64");
      expect(() => decodeCursor(encoded, options)).toThrow(
        "Invalid pagination cursor for this order. Start from the first page.",
      );
    },
  );
});

it("preserves exact string keys and enforces scalar type and nullability contracts with fast-check", async () => {
  const identifier = fc.oneof(
    fc.string({ unit: "binary", maxLength: 64 }),
    fc.bigInt().map(String),
    fc.uuid().map((id) => id.toUpperCase()),
  );
  await fc.assert(
    fc.property(
      identifier,
      fc.string({ maxLength: 32 }),
      fc.double({ noNaN: true, noDefaultInfinity: true }),
      fc.boolean(),
      (id, strVal, rawNumVal, boolVal) => {
        const numVal = Object.is(rawNumVal, -0) ? 0 : rawNumVal;
        const plain = { id };
        const dated = { id, value: "2026-01-01T00:00:00Z" };
        const strCursor = { id, value: strVal };
        const numCursor = { id, value: numVal };
        const boolCursor = { id, value: boolVal };
        const nullCursor = { id, value: null };

        expect(decodeCursor(encodeCursor(plain))).toStrictEqual(plain);
        expect(
          decodeCursor(encodeCursor(plain), { field: "id" }),
        ).toStrictEqual(plain);
        expect(
          decodeCursor(encodeCursor(dated), {
            field: "updatedAt",
            type: "datetime",
            nonNullable: true,
          }),
        ).toStrictEqual(dated);
        expect(
          decodeCursor(encodeCursor(strCursor), {
            field: "title",
            type: "string",
            nonNullable: true,
          }),
        ).toStrictEqual(strCursor);
        expect(
          decodeCursor(encodeCursor(numCursor), {
            field: "priority",
            type: "number",
            nonNullable: true,
          }),
        ).toStrictEqual(numCursor);
        expect(
          decodeCursor(encodeCursor(boolCursor), {
            field: "enabled",
            type: "boolean",
            nonNullable: true,
          }),
        ).toStrictEqual(boolCursor);
        expect(
          decodeCursor(encodeCursor(nullCursor), {
            field: "priority",
            type: "number",
            nonNullable: false,
          }),
        ).toStrictEqual(nullCursor);
      },
    ),
  );
});

describe("PostgreSQL cursor boundaries", () => {
  const invalid = expect.objectContaining({
    extensions: { code: "BAD_USER_INPUT" },
  });

  it("accepts UUIDs regardless of case, but checks version and variant bits", async () => {
    const options = { idColumnType: "uuid" };
    await fc.assert(
      fc.property(fc.uuid({ version: 7 }), (uuid) => {
        const id = uuid.toUpperCase();
        expect(decodeCursor(encodeCursor({ id }), options)).toEqual({ id });
        for (const index of [14, 19]) {
          const bad = id.slice(0, index) + "0" + id.slice(index + 1);
          expect(() =>
            decodeCursor(encodeCursor({ id: bad }), options),
          ).toThrow(invalid);
        }
      }),
    );
  });

  it.each(["bigint", "int8", "bigserial", "serial8"])(
    "validates %s IDs as signed 64-bit decimals without losing precision",
    async (idColumnType) => {
      const options = { idColumnType, field: "title", type: "string" } as const;
      const decode = (id: string) =>
        decodeCursor(encodeCursor({ id, value: null }), options);
      const min = -(2n ** 63n);
      const max = -min - 1n;
      for (const id of [min, 0n, max].map(String)) {
        expect(decode(id)).toEqual({ id, value: null });
      }
      for (const id of [
        "",
        " ",
        "-",
        "1e2",
        "1.2",
        "0xff",
        "12x",
        "x12",
        "+1",
        "0".repeat(20),
        String(min - 1n),
        String(max + 1n),
      ]) {
        expect(() => decode(id)).toThrow(invalid);
      }
      await fc.assert(
        fc.property(fc.bigInt({ min: min * 2n, max: max * 2n }), (value) => {
          const id = String(value);
          if (value >= min && value <= max) {
            expect(decode(id).id).toBe(id);
          } else {
            expect(() => decode(id)).toThrow(invalid);
          }
        }),
      );
    },
  );

  it("checks the calendar year and both offset limits without shifting timestamps", async () => {
    const id = fixtureId(1);
    const decode = (type: "date" | "datetime", value: string | null) =>
      decodeCursor(encodeCursor({ id, value }), { field: "time", type });
    for (const type of ["date", "datetime"] as const) {
      const suffix = type === "date" ? "" : "T00:00:00Z";
      expect(() => decode(type, "0000-02-29" + suffix)).toThrow(invalid);
      expect(decode(type, null).value).toBeNull();
      for (const day of ["0001-01-01", "9999-12-31"]) {
        expect(decode(type, day + suffix).value).toBe(day + suffix);
      }
    }
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 23 }),
        fc.constantFrom("+", "-"),
        (hour, sign) => {
          const value = `2028-02-29T00:00:00${sign}${String(hour).padStart(2, "0")}:59`;
          if (hour < 16) {
            expect(decode("datetime", value).value).toBe(value);
          } else {
            expect(() => decode("datetime", value)).toThrow(invalid);
          }
        },
      ),
    );
  });
});
