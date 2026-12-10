import { resolveMastraServerPrefix } from "./resolve-mastra-server-prefix.util.js";

describe("resolveMastraServerPrefix", () => {
  it("rejects non-string paths during registration", () => {
    // @ts-expect-error JavaScript callers can supply a non-string path.
    expect(() => resolveMastraServerPrefix(false)).toThrow(
      "Mastra server path must be a string",
    );
  });
});
