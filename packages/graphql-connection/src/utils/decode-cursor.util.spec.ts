import { fixtureId } from "../../test/fixture-id.js";
import { decodeCursor } from "./decode-cursor.util.js";
import { encodeCursor } from "./encode-cursor.util.js";

describe("pagination cursors", () => {
  const id = fixtureId(1);
  const createdAt = "2026-11-29T00:00:00.000Z";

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
    encodeCursor({ id: "invalid-uuid", value: "name" }),
    encodeCursor({ id }),
    Buffer.from(JSON.stringify({ id, createdAt })).toString("base64"),
    encodeCursor({ id, value: { title: "invalid" } }),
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
