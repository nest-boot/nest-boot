import { expect, test } from "@playwright/test";
import { sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator, testPassword } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { uniqueSeed } from "./utils/unique";

test("filters administrator users and preserves filters across pagination and reloads", async ({
  page,
}) => {
  const seed = uniqueSeed("user-filter");
  const name = `Filter users ${seed}`;
  await signInAsE2eAdministrator(page);
  for (let index = 0; index < 3; index += 1) {
    await graphqlRequest(
      page.request,
      "mutation($input: UserCreateInput!) { userCreate(input: $input) { id } }",
      {
        input: {
          name,
          email: `${seed}-${index}@example.com`,
          password: testPassword,
        },
      },
    );
  }

  await page.goto("/admin/users");
  const search = page.getByRole("combobox", {
    name: "Search name or email",
    exact: true,
  });
  const rows = page.getByRole("row").filter({ hasText: name });
  await search.fill(`${seed}*`);
  await search.press("Enter");
  await expect(rows).toHaveCount(3);

  const smallPageUrl = new URL(page.url());
  smallPageUrl.searchParams.set("first", "2");
  await page.goto(smallPageUrl.href);
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(rows).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("after")).toBeTruthy();

  await sortList(page, "Created at", "Ascending");
  await expect(rows).toHaveCount(3);
  expect(new URL(page.url()).searchParams.has("after")).toBe(false);
  await expect(rows.first()).toContainText(seed + "-0@example.com");
  await page
    .getByRole("button", { name: "Search and filter", exact: true })
    .click();
  await page.getByRole("option", { name: "Name", exact: true }).click();
  const nameFilter = page.getByRole("textbox", { name: "Name", exact: true });
  await nameFilter.fill(name);
  await nameFilter.press("Enter");
  await page.keyboard.press("Escape");
  await expect(rows).toHaveCount(3);
  expect(new URL(page.url()).searchParams.has("after")).toBe(false);
  expect(new URL(page.url()).searchParams.get("query")).toBe(`${seed}*`);

  const filteredPageUrl = new URL(page.url());
  filteredPageUrl.searchParams.set("first", "2");
  await page.goto(filteredPageUrl.href);
  await expect(rows).toHaveCount(2);
  const filterParam = new URL(page.url()).searchParams.get("filter");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(rows).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("filter")).toBe(filterParam);
  await page
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await expect(rows).toHaveCount(2);
  await page.reload();
  await expect(rows).toHaveCount(2);
  await expect(search).toHaveValue(`${seed}*`);
  expect(new URL(page.url()).searchParams.get("filter")).toBe(filterParam);

  await page
    .getByRole("button", { name: "Search and filter", exact: true })
    .click();
  await page.getByRole("option", { name: "Email", exact: true }).click();
  const email = `${seed}-0@example.com`;
  const emailFilter = page.getByRole("textbox", { name: "Email", exact: true });
  await emailFilter.fill(email);
  await emailFilter.press("Enter");
  await page.keyboard.press("Escape");
  await expect(rows).toHaveCount(1);
  expect(JSON.parse(new URL(page.url()).searchParams.get("orderBy")!)).toEqual({
    field: "CREATED_AT",
    direction: "ASC",
  });
  await expect(rows).toContainText(email);
  await page.reload();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(email);

  const dateUrl = new URL(page.url());
  dateUrl.searchParams.set(
    "filter",
    JSON.stringify({
      name: { $eq: name },
      created_at: { $lte: "2000-01-01T00:00:00.000Z" },
    }),
  );
  const dateResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/graphql") &&
      response.request().postDataJSON()?.operationName ===
        "getUsersFromUsersRoute",
  );
  await page.goto(dateUrl.href);
  expect((await (await dateResponse).json()).errors).toBeUndefined();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText("No items found", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Created / }).click();
  await page
    .getByRole("button", { name: "Remove filter", exact: true })
    .click();
  await expect(rows).toHaveCount(3);
});

test("distinguishes a failed user detail query from a missing user", async ({
  page,
}) => {
  const name = uniqueSeed("user-details");
  await signInAsE2eAdministrator(page);
  const { userCreate } = await graphqlRequest<{ userCreate: { id: string } }>(
    page.request,
    "mutation($input: UserCreateInput!) { userCreate(input: $input) { id } }",
    { input: { name, email: `${name}@example.com`, password: testPassword } },
  );
  let fail = true;
  await page.route("**/api/graphql", async (route) => {
    const request = route.request().postDataJSON();
    if (
      fail &&
      request?.operationName === "getUserFromUserRoute" &&
      request.variables.includeSessions
    ) {
      fail = false;
      return route.fulfill({
        json: { errors: [{ message: "Temporarily unavailable" }] },
      });
    }
    return route.continue();
  });
  await page.goto(`/admin/users/${userCreate.id}`);
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Could not load the requested data." });
  await expect(alert).toBeVisible();
  await expect(page.getByText("User not found", { exact: true })).toHaveCount(
    0,
  );
  await alert.getByRole("button").click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
});
