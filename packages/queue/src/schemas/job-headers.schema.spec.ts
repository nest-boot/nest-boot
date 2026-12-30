import * as fc from "fast-check";

import { jobHeadersSchema } from "./job-headers.schema.js";

describe("job headers", () => {
  it("preserves string metadata while stripping the prototype key", async () => {
    await fc.assert(
      fc.property(fc.dictionary(fc.string(), fc.string()), (headers) => {
        const expected = Object.fromEntries(
          Object.entries(headers).filter(([key]) => key !== "__proto__"),
        );
        expect(jobHeadersSchema.parse(headers)).toStrictEqual(expected);
      }),
      { examples: [[{ ["__proto__"]: "", "trace-id": "request" }]] },
    );
  });

  it.each([null, true, 1, ["abc"], { userId: "actor" }])(
    "rejects non-string values like %j",
    (value) => {
      expect(jobHeadersSchema.safeParse({ auth: value }).success).toBe(false);
    },
  );
});
