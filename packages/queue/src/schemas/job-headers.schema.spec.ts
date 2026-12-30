import * as fc from "fast-check";

import { jobHeadersSchema } from "./job-headers.schema.js";

describe("job context wire format", () => {
  const context = { language: "fr", timezone: "+08:00" };

  it("accepts an actor with at most one credential for any combination of references", async () => {
    const id = fc.option(fc.uuid(), {
      nil: undefined,
      freq: 2,
    });
    await fc.assert(
      fc.property(
        fc.record({
          userId: id,
          workspaceId: id,
          workspaceMemberId: id,
          apiKeyId: id,
          oauthAccessTokenId: id,
        }),
        (auth) => {
          const actors = [auth.userId, auth.workspaceId].filter(Boolean);
          const credentials = [auth.apiKeyId, auth.oauthAccessTokenId].filter(
            Boolean,
          );
          const valid = actors.length > 0 && credentials.length <= 1;
          expect(jobHeadersSchema.safeParse({ ...context, auth }).success).toBe(
            valid,
          );
        },
      ),
    );
  });

  it.each([
    "userId",
    "workspaceId",
    "workspaceMemberId",
    "apiKeyId",
    "oauthAccessTokenId",
  ])("rejects an empty %s", (field) => {
    const auth = { userId: "u", workspaceId: "w", [field]: "" };
    expect(jobHeadersSchema.safeParse({ ...context, auth }).success).toBe(
      false,
    );
  });

  it("accepts plain jobs but rejects extra fields in either envelope", () => {
    expect(jobHeadersSchema.parse(context)).toEqual(context);
    expect(
      jobHeadersSchema.safeParse({ ...context, permissions: [] }).success,
    ).toBe(false);
    expect(
      jobHeadersSchema.safeParse({
        ...context,
        auth: { userId: "u", token: "raw" },
      }).success,
    ).toBe(false);
  });
});
