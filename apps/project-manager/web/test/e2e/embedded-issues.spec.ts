import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import { addListFilter, clearListFilters } from "./utils/data-filter.js";
import type { Page } from "@playwright/test";

async function setup(page: Page) {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue picker");
  const headers = { "x-workspace": workspace.slug };
  const { parent } = await graphqlRequest<{ parent: { id: string } }>(
    page.request,
    'mutation {parent:issueCreate(input:{title:"Planning"}){id} design:issueCreate(input:{title:"Design"}){id} build:issueCreate(input:{title:"Build"}){id}}',
    {},
    headers,
  );
  return {
    parent,
    headers,
    path: "/workspaces/" + workspace.slug + "/issues/" + parent.id,
  };
}

test("selects existing sub-issues across pages and search, without reparenting", async ({
  page,
}) => {
  const { parent, headers, path } = await setup(page);
  for (let i = 0; i < 2; i++) {
    const issues = Array.from(
      { length: 5 },
      (_, j) => `item${j}:issueCreate(input:{title:"Ticket ${i * 5 + j}"}){id}`,
    ).join(" ");
    await graphqlRequest(
      page.request,
      "mutation {" + issues + "}",
      {},
      headers,
    );
  }
  await page.goto(path);
  const card = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name: "Sub-issues" }) });
  const add = page
    .locator('[data-slot="page-actions"]')
    .getByRole("button", { name: "Link issues" });
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Link as sub-issues" });
  const done = dialog.getByRole("button", { name: "Done", exact: true });
  await expect(done).toBeDisabled();
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(
    dialog.getByRole("row").getByRole("checkbox", { name: /^#/ }),
  ).toHaveCount(10);
  await expect(done).toBeInViewport({ ratio: 1 });
  expect(
    await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight),
  ).toBe(true);
  await expect(
    dialog.getByRole("button", { name: "Create sub-issue" }),
  ).toHaveCount(0);
  await addListFilter(page, "Status", "Backlog");
  await expect(dialog).toBeVisible();
  await dialog.getByText("Ticket 9", { exact: true }).click();
  await expect(
    dialog.getByRole("checkbox", { name: /Ticket 9/ }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Next page" }).click();
  await dialog.getByRole("checkbox", { name: /Design/ }).click();
  await expect(dialog.getByRole("checkbox", { name: /Planning/ })).toHaveCount(
    0,
  );
  await expect(dialog.getByText("2 issues selected")).toBeVisible();
  const search = dialog.getByRole("combobox", { name: "Search issues" });
  await search.fill("Ticket");
  await search.press("Enter");
  await expect(
    dialog.getByRole("checkbox", { name: /Ticket 9/ }),
  ).toBeChecked();
  await done.click();
  await expect(dialog).toBeHidden();
  await expect(card.getByRole("link")).toHaveCount(2);
  await expect(card.getByTitle("Drag to reorder")).toHaveCount(2);
  const filter = card.getByRole("combobox", { name: "Search issues" });
  await filter.fill("Design");
  await filter.press("Enter");
  await expect(card.getByRole("link")).toHaveCount(1);
  await expect(card.getByTitle("Drag to reorder")).toHaveCount(0);
  await clearListFilters(page);
  await expect(card.getByRole("link")).toHaveCount(2);
  await add.click();
  await expect(
    dialog.getByRole("row").getByRole("checkbox", { name: /^#/ }),
  ).toHaveCount(10);
  await expect(
    dialog.getByRole("checkbox", { name: /Ticket 9|Design|Planning/ }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  const row = card.getByRole("row").filter({ hasText: "Design" });
  await row.getByRole("button", { name: "Open row actions" }).click();
  await page.getByRole("menuitem", { name: "Remove sub-issue" }).click();
  await expect(row).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(parent.id + "$"));
});

test("keeps the selected tasks when the picker switches between table and list", async ({
  page,
}) => {
  const { path } = await setup(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(path);
  await page.getByRole("button", { name: "Link issues" }).click();
  const dialog = page.getByRole("dialog", { name: "Link as sub-issues" });
  const design = dialog.getByRole("checkbox", { name: /Design/ });
  await expect(dialog.getByRole("columnheader")).toHaveText([
    "",
    "Title",
    "Status",
    "Assignee",
  ]);
  await expect(dialog).toHaveCSS("width", "768px");
  const all = dialog.getByRole("checkbox", { name: "Select all rows" });
  await all.click();
  await expect(dialog.getByText("2 issues selected")).toBeVisible();
  await all.click();
  await expect(design).not.toBeChecked();
  await design.press("Space");
  await expect(all).toHaveAttribute("aria-checked", "mixed");
  for (const width of [767, 390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(dialog.getByRole("table")).toHaveCount(width < 768 ? 0 : 1);
    await expect(dialog.getByRole("listitem")).toHaveCount(width < 768 ? 2 : 0);
    await expect(dialog).toHaveCSS(
      "width",
      width - (width < 768 ? 16 : 32) + "px",
    );
    await expect(design).toBeChecked();
    await expect(dialog.locator('[data-slot="selection-bar"]')).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Done", exact: true }),
    ).toBeInViewport();
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("keeps relation selection local until confirmation on a narrow screen", async ({
  page,
}) => {
  const { path } = await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  const add = page.getByRole("button", { name: "Add relation", exact: true });
  const dialog = page.getByRole("dialog", { name: "Add relation" });
  await add.click();
  await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  await dialog.getByRole("checkbox", { name: /Design/ }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await add.click();
  await expect(
    dialog.getByRole("checkbox", { name: /Design/ }),
  ).not.toBeChecked();
  await dialog.getByRole("checkbox", { name: /Design/ }).click();
  await dialog.getByRole("checkbox", { name: /Build/ }).click();
  await expect(dialog.getByText("2 issues selected")).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Remove relation" }),
  ).toHaveCount(2);
});

test("retains only unsaved choices when a parent cycle is rejected", async ({
  page,
}) => {
  const { headers, parent, path } = await setup(page);
  const { issueCreate } = await graphqlRequest<{ issueCreate: { id: string } }>(
    page.request,
    'mutation ($parent:ID!){issueCreate(input:{title:"Nested",parentId:$parent}){id}}',
    { parent: parent.id },
    headers,
  );
  await page.goto(path.replace(parent.id, issueCreate.id));
  await page.getByRole("button", { name: "Link issues" }).click();
  const dialog = page.getByRole("dialog", { name: "Link as sub-issues" });
  const choice = (title: string) =>
    dialog.getByRole("checkbox", { name: new RegExp(title) });
  await choice("Design").click();
  await choice("Planning").click();
  await choice("Build").click();
  const done = dialog.getByRole("button", { name: "Done", exact: true });
  await done.click();
  await expect(dialog.getByRole("alert")).toContainText("#1");
  await expect(dialog.getByText("2 issues selected")).toBeVisible();
  await expect(choice("Design")).toBeDisabled();
  await expect(choice("Design")).toBeChecked();
  const all = dialog.getByRole("checkbox", { name: "Select all rows" });
  await all.click();
  await expect(choice("Design")).toBeChecked();
  await expect(done).toBeDisabled();
  await all.click();
  await expect(dialog.getByText("2 issues selected")).toBeVisible();
  await choice("Planning").click();
  await done.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("link", { name: /^(Design|Build)$/ }),
  ).toHaveCount(2);
});

test("switching to a duplicate requires one explicit target", async ({
  page,
}) => {
  const { path } = await setup(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Add relation", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add relation" });
  for (const name of [/Design/, /Build/])
    await dialog.getByRole("checkbox", { name }).click();
  await dialog.getByRole("combobox", { name: "Relation type" }).click();
  await page.getByRole("option", { name: "Duplicate of", exact: true }).click();
  await expect(dialog.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Done", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("radio", { name: /Design/ }).click();
  await dialog.getByRole("radio", { name: /Build/ }).click();
  await expect(dialog.getByRole("radio", { checked: true })).toHaveCount(1);
  await expect(dialog.getByRole("radio", { name: /Build/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Remove relation" }),
  ).toHaveCount(0);
});
