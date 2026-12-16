import { expect, test } from "@playwright/test";

test("proxies backend endpoints and keeps similarly named paths in the SPA", async ({
  request,
}) => {
  const health = await request.get("/health?probe=1");
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({ status: "ok" });
  expect((await request.get("/metrics")).status()).toBe(401);
  expect((await request.get("/api/auth/ok")).status()).toBe(200);

  for (const path of ["/healthcare", "/mcp-client", "/api/author"]) {
    const response = await request.get(path, {
      headers: { Accept: "text/html" },
    });
    expect(response.headers()["content-type"], path).toContain("text/html");
  }
});
