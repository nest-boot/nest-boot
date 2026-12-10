import { resolveMetricsOptions } from "./resolve-metrics-options.util.js";
describe("resolveMetricsOptions", () => {
  it("rejects blank or untrimmed paths", () => {
    for (const invalidPath of ["", "   ", " /metrics", "/metrics "]) {
      expect(() => resolveMetricsOptions({ path: invalidPath })).toThrow(
        "Metrics path must be a non-empty trimmed string",
      );
    }
  });
});
