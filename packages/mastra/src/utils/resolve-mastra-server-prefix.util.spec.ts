import { resolveMastraServerPrefix } from "./resolve-mastra-server-prefix.util.js";

describe("resolveMastraServerPrefix", () => {
  it.each([
    [undefined, "/api/mastra"],
    [" / ", "/api"],
    ["", "/api"],
    [" v1///agents/ ", "/v1/agents"],
  ])("normalizes %s without Studio", (path, expected) => {
    expect(resolveMastraServerPrefix(path)).toBe(expected);
  });

  it.each(["../api", "/api?x", "/api#x"])("rejects %s", (path) => {
    expect(() => resolveMastraServerPrefix(path)).toThrow("Invalid base path");
  });
});
