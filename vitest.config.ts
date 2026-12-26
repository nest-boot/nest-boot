import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    hookTimeout: 60_000,
    passWithNoTests: true,
    coverage: {
      include: ["packages/*/src/**/*.ts", "packages/*/dist/**/*.js"],
      exclude: ["**/*.spec.ts", "**/*.spec-d.ts", "packages/*/dist/test/**"],
      autoAttachSubprocess: true,
      reporter: ["text", "html", "json", "json-summary"],
    },
    projects: [
      "packages/*/vitest.config.ts",
      "apps/*/vitest.config.ts",
      "examples/*/vitest.config.ts",
      "apps/*/vitest.web.config.ts",
      "examples/*/vitest.web.config.ts",
    ],
  },
});
