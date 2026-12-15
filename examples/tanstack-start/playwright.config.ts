import { defineConfig } from "@playwright/test";

const modes = [
  { name: "production", port: 45011, command: "node dist/main.js" },
  { name: "development", port: 45012, command: "node dist/main.js --dev" },
];

export default defineConfig({
  testDir: "./test/e2e",
  webServer: modes.map(({ port, command }) => ({
    command,
    env: { PORT: String(port) },
    wait: { stdout: /http:\/\/127\.0\.0\.1:/ },
  })),
  projects: modes.map(({ name, port }) => ({
    name,
    use: { baseURL: `http://127.0.0.1:${port}` },
  })),
});
