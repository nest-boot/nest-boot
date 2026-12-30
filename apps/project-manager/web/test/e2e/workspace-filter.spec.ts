import { expect, test } from "@playwright/test";

import { registerUserByApi } from "./utils/auth";
import { uniqueSeed } from "./utils/unique";
import { createWorkspaceByApi } from "./utils/workspace";

test("filters workspaces, preserves pagination state, and opens rows without an arrow action", async ({
  page,
}) => {
  const seed = uniqueSeed("workspace-filter");
  const name = `${seed} Deployment`;
  const query = "deployment";
  await registerUserByApi(page.request, {
    email: `${seed}@example.com`,
    name: "Workspace filter owner",
  });
  for (let index = 0; index < 3; index += 1) {
    await createWorkspaceByApi(page, name);
  }
  const other = await createWorkspaceByApi(page, `${seed} Archive`);

  await page.goto("/user/workspaces");
  const links = page.getByRole("table").getByRole("link");
  const search = page.getByRole("combobox", {
    name: "Search workspace names",
    exact: true,
  });
  await expect(links).toHaveCount(4);
  await expect(page.getByRole("columnheader")).toHaveCount(3);
  await search.fill(query);
  await search.press("Enter");
  await expect(links).toHaveCount(3);

  const smallPageUrl = new URL(page.url());
  smallPageUrl.searchParams.set("first", "2");
  await page.goto(smallPageUrl.href);
  await expect(links).toHaveCount(2);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(links).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("after")).toBeTruthy();

  await page
    .getByRole("button", { name: "Search and filter", exact: true })
    .click();
  await page.getByRole("option", { name: "Name", exact: true }).click();
  const nameFilter = page.getByRole("textbox", { name: "Name", exact: true });
  await nameFilter.fill(name);
  await nameFilter.press("Enter");
  await page.keyboard.press("Escape");
  await expect(links).toHaveCount(3);
  expect(new URL(page.url()).searchParams.has("after")).toBe(false);
  expect(new URL(page.url()).searchParams.get("query")).toBe(query);

  const filteredPageUrl = new URL(page.url());
  filteredPageUrl.searchParams.set("first", "2");
  await page.goto(filteredPageUrl.href);
  await expect(links).toHaveCount(2);
  const filterParam = new URL(page.url()).searchParams.get("filter");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(links).toHaveCount(1);
  await page
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await expect(links).toHaveCount(2);
  await page.reload();
  await expect(links).toHaveCount(2);
  await expect(search).toHaveValue(query);
  expect(new URL(page.url()).searchParams.get("filter")).toBe(filterParam);

  await search.fill("");
  await search.press("Enter");
  await expect(links).toHaveCount(3);
  await page.getByRole("button", { name: /^Name / }).click();
  await nameFilter.fill(other.name);
  await nameFilter.press("Enter");
  await page.keyboard.press("Escape");
  await expect(links).toHaveCount(1);
  const target = page.getByRole("link", { name: other.name, exact: true });
  await expect(target).toBeVisible();

  const row = page.getByRole("row").filter({ has: target });
  await expect(row.getByRole("button")).toHaveCount(0);
  await row.getByRole("cell").nth(2).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${other.slug}$`));
  await page.goBack();
  await expect(target).toBeVisible();
  await target.focus();
  await target.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/workspaces/${other.slug}$`));
  await page.goBack();
  await expect(target).toBeVisible();

  const dateUrl = new URL(page.url());
  const cutoff = "2000-01-01T00:00:00.000Z";
  dateUrl.searchParams.set(
    "filter",
    JSON.stringify({
      name: { $eq: other.name },
      created_at: { $lte: cutoff },
    }),
  );
  const dateResponse = page.waitForResponse((response) => {
    if (!response.url().endsWith("/api/graphql")) return false;
    const request = response.request().postDataJSON();
    return (
      request?.operationName === "getWorkspacesFromUserWorkspacesRoute" &&
      request.variables?.filter?.created_at?.$lte === cutoff
    );
  });
  await page.goto(dateUrl.href);
  expect((await (await dateResponse).json()).errors).toBeUndefined();
  await expect(links).toHaveCount(0);
  await expect(page.getByText("No items found", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Created / }).click();
  await page
    .getByRole("button", { name: "Remove filter", exact: true })
    .click();
  await expect(target).toBeVisible();
});
