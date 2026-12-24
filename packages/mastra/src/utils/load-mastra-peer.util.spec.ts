import { loadMastraPeer } from "./load-mastra-peer.util.js";

describe("loadMastraPeer", () => {
  it("reports the missing peer and preserves the original cause", async () => {
    const error = Object.assign(new Error("Cannot find package '@mastra/pg'"), {
      code: "ERR_MODULE_NOT_FOUND",
    });
    await expect(
      loadMastraPeer("@mastra/pg", () => Promise.reject(error)),
    ).rejects.toMatchObject({
      message: expect.stringContaining("pnpm add @mastra/pg"),
      cause: error,
    });
  });

  it("does not misreport a transitive dependency as a missing peer", async () => {
    const error = Object.assign(
      new Error(
        "Cannot find package 'pg' imported from /node_modules/@mastra/pg/index.js",
      ),
      {
        code: "ERR_MODULE_NOT_FOUND",
      },
    );
    await expect(
      loadMastraPeer("@mastra/pg", () => Promise.reject(error)),
    ).rejects.toBe(error);
  });
});
