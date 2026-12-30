import { expect, test } from "@playwright/test";

import { registerUserByApi } from "./utils/auth";
import { uniqueSeed } from "./utils/unique";
import { createWorkspaceByApi } from "./utils/workspace";

test("lets the user correct invalid list searches", async ({ page }) => {
  const name = uniqueSeed("search-owner");
  await registerUserByApi(page.request, { name, email: `${name}@example.com` });
  const workspace = await createWorkspaceByApi(page, "Search errors");

  for (const path of [
    `/workspaces/${workspace.slug}/settings/members`,
    "/user/api-keys",
  ]) {
    await page.goto(path);
    const search = page.getByRole("combobox", {
      name:
        path === "/user/api-keys" ? "Search API keys" : "Search name or email",
      exact: true,
    });
    await search.fill("(");
    await search.press("Enter");
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "Check your search or filters" });
    await expect(alert).toBeVisible();
    await expect(page.getByText("No items found", { exact: true })).toHaveCount(
      0,
    );
    await expect(alert.getByRole("button", { name: "Retry" })).toHaveCount(0);
    await search.fill("");
    await search.press("Enter");
    if (path === "/user/api-keys") {
      await expect(
        page.getByText("No items found", { exact: true }),
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole("row").filter({ hasText: name }),
      ).toBeVisible();
    }
    await expect(alert).toHaveCount(0);
  }
});

test("retries a failed session list read and restores the current session", async ({
  page,
}) => {
  const name = uniqueSeed("session-list");
  await registerUserByApi(page.request, { name, email: `${name}@example.com` });
  let failRead = true;
  await page.route("**/api/graphql", async (route) => {
    if (
      failRead &&
      route.request().postDataJSON()?.operationName ===
        "getSessionsFromUserSecurity"
    ) {
      failRead = false;
      return route.fulfill({
        json: { errors: [{ message: "Temporarily unavailable" }] },
      });
    }
    return route.continue();
  });

  await page.goto("/user/security");
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Could not load the requested data." });
  await expect(alert).toBeVisible();
  await expect(page.getByText("No active sessions were found.")).toHaveCount(0);
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByText("Current session", { exact: true }),
  ).toBeVisible();
  await expect(alert).toHaveCount(0);
});
