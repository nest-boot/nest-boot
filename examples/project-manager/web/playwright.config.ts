import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const clientUrl = process.env.CLIENT_E2E_URL ?? "http://127.0.0.1:3100";
const clientPort = new URL(clientUrl).port || "80";
const browserChannel = process.env.PLAYWRIGHT_BROWSER_CHANNEL;
const parsedWorkers = Number(process.env.PLAYWRIGHT_WORKERS);
const configuredWorkers =
  Number.isInteger(parsedWorkers) && parsedWorkers > 0
    ? parsedWorkers
    : process.env.CI
      ? 3
      : undefined;
const skipBuild =
  process.env.E2E_SKIP_BUILD === "1" || process.env.E2E_SKIP_BUILD === "true";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: configuredWorkers,
  expect: {
    timeout: 15_000,
  },
  reporter: process.env.CI
    ? [
        ["github"],
        ["html", { open: "never", outputFolder: "playwright-report" }],
      ]
    : "list",
  use: {
    baseURL: clientUrl,
    locale: "en-US",
    screenshot: "only-on-failure",
    timezoneId: "UTC",
    trace: "retain-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(browserChannel ? { channel: browserChannel } : {}),
      },
    },
  ],
  webServer: {
    command: skipBuild
      ? "node web/e2e/utils/start-e2e-backend.ts"
      : "pnpm build && node web/e2e/utils/start-e2e-backend.ts",
    cwd: resolve(import.meta.dirname, ".."),
    env: { PORT: clientPort, APP_URL: clientUrl, AUTH_URL: clientUrl },
    gracefulShutdown: { signal: "SIGTERM", timeout: 30_000 },
    reuseExistingServer: false,
    timeout: 120_000,
    wait: { stdout: /Example E2E backend ready/ },
  },
});
