import { expect, test } from "@playwright/test";

test("renders with Nest, hydrates and resolves the same service for a new request", async ({
  page,
  request,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => {
    errors.push(error);
  });
  await page.setExtraHTTPHeaders({ "x-request-id": "document-request" });
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  expect(await response?.text()).toContain("<dd>document-request</dd>");
  await page.setExtraHTTPHeaders({ "x-request-id": "function-request" });
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.locator("dd")).toHaveText([
    "document-request",
    "function-request",
  ]);
  const api = await request.get("/api/trace", {
    headers: { "x-request-id": "rest-request" },
  });
  expect(await api.json()).toEqual({ requestId: "rest-request" });
  expect(errors).toEqual([]);
});

test("renders the Start 404 for an unmatched URL under /api", async ({
  page,
}) => {
  const response = await page.goto("/api/missing");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
});
