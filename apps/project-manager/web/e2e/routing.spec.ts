import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

test("serves backend endpoints and keeps similarly named paths in the web app", async ({
  request,
}) => {
  const health = await request.get("/api/health?probe=1");
  expect(health.status()).toBe(200);
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  expect(await health.json()).toMatchObject({ status: "ok", version });
  expect((await request.get("/metrics")).status()).toBe(401);
  expect((await request.get("/api/auth/ok")).status()).toBe(200);

  for (const path of ["/api/healthcare", "/mcp-client", "/api/author"]) {
    const response = await request.get(path, {
      headers: { Accept: "text/html" },
    });
    expect(response.headers()["content-type"], path).toContain("text/html");
  }
});
