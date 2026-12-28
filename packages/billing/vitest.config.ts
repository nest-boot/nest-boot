import { randomBytes } from "node:crypto";

import { defineConfig } from "vitest/config";

const testEnv = {
  APP_URL: "http://localhost",
  APP_SECRET: randomBytes(32).toString("base64url"),
  QUEUE_PREFIX: "nest-boot-billing-test",
  SCHEDULE_QUEUE_PREFIX: "nest-boot-billing-test",
};

export default defineConfig({
  ssr: { resolve: { conditions: ["node", "module-sync"] } },
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    hookTimeout: 60_000,
    globals: true,
    root: "./",
    passWithNoTests: true,
    coverage: {
      exclude: ["**/*.spec.ts", "**/*.spec-d.ts", "bin/**", "test/**"],
      autoAttachSubprocess: true,
      reporter: ["text", "html", "json", "json-summary"],
    },
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.spec.ts"],
          testTimeout: 15000,
        },
      },
      {
        test: {
          name: "integration",
          env: testEnv,
          include: ["test/integration/**/*.spec.ts"],
          testTimeout: 30000,
        },
      },
      {
        test: {
          name: "e2e",
          env: testEnv,
          include: ["test/e2e/**/*.spec.ts"],
          testTimeout: 60000,
        },
      },
    ],
  },
});
