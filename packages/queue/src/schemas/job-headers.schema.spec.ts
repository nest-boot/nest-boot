import * as fc from "fast-check";

import { jobHeadersSchema } from "./job-headers.schema.js";

describe("job headers", () => {
  it("round-trips string metadata without interpreting application keys", async () => {
    await fc.assert(
      fc.property(fc.dictionary(fc.string(), fc.string()), (headers) => {
        expect(jobHeadersSchema.parse(headers)).toEqual(headers);
      }),
    );
  });

  it.each([null, true, 1, ["abc"], { userId: "actor" }])(
    "rejects non-string values like %j",
    (value) => {
      expect(jobHeadersSchema.safeParse({ auth: value }).success).toBe(false);
    },
  );
});
