import { join } from "node:path";

const defaults = {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  mutate: ["src/**/*.ts", "!src/**/*.{spec,spec-d}.ts"],
  testFiles: ["src/**/*.spec.ts"],
  ignorePatterns: ["dist/**", "coverage/**", ".turbo/**"],
  // Keep sandbox package manifests outside pnpm workspaces and package lint runs.
  tempDirName: join(import.meta.dirname, ".stryker-tmp"),
  incremental: !process.env.CI,
  concurrency: 2,
  reporters: ["clear-text", "html"],
};

export default defaults;

// Stryker 10 activates mutants after imports when testFiles is set. Select
// specs in the sandbox so module-level schemas and regexes are mutated too.
export function mutationSuite(mutate, specs) {
  return {
    ...defaults,
    mutate,
    testFiles: [],
    ignorePatterns: [
      ...defaults.ignorePatterns,
      "**/*.spec.ts",
      ...specs.map((spec) => "!" + spec),
    ],
  };
}
