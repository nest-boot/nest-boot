import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import { addListFilter, sortList } from "./utils/data-filter.js";
import { graphqlRequest } from "./utils/graphql.js";

for (const resource of ["issues", "projects"] as const) {
  test(`manages saved ${resource} views and keeps temporary edits separate`, async ({
    page,
  }) => {
    await signInAsE2eAdministrator(page);
    const workspace = await createWorkspaceByApi(page, "List views");
    const headers = { "x-workspace": workspace.slug };
    const path = `/workspaces/${workspace.slug}/${resource}`;
    await page.goto(path);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const action = (name: string) =>
      page.getByRole("menuitem", { name, exact: true });
    const view = (name: string) => button("View: " + name);
    const search = page.getByRole("combobox", { name: "Search " + resource });
    const dialog = page.getByRole("dialog");
    const name = dialog.getByRole("textbox", { name: "View name" });
    const confirm = async (text: string) => {
      await dialog.getByRole("button", { name: text, exact: true }).click();
      await expect(dialog).toBeHidden();
    };
    await expect(view("Active")).toBeEnabled();
    if (resource === "issues") await addListFilter(page, "Priority", "Urgent");
    await sortList(page, "Priority");
    await expect(page).toHaveURL(/PRIORITY/);
    await search.fill("alpha");
    await search.press("Enter");
    await button("Save").click();
    await action("Save as new view").click();
    await expect(
      dialog.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await name.fill("Alpha");
    await confirm("Save");
    await expect(view("Alpha")).toBeEnabled();
    await expect(button("Reset view")).toBeHidden();
    await page.reload();
    await expect(view("Alpha")).toBeEnabled();
    await expect(search).toHaveValue("alpha");
    await search.fill("beta");
    await search.press("Enter");
    await button("Reset view").click();
    await expect(search).toHaveValue("alpha");
    await search.fill("beta");
    await search.press("Enter");
    await button("Save").click();
    await action("Update view").click();
    await confirm("Update view");
    await expect(button("Reset view")).toBeHidden();
    await view("Alpha").click();
    await action("Actions for Alpha").click();
    await action("Rename view").click();
    await name.fill("Beta");
    await confirm("Save");
    await view("Beta").click();
    await action("Actions for Beta").click();
    await expect(action("Share view")).toHaveCount(0);
    await action("Duplicate view").click();
    await name.fill("Copy");
    await confirm("Save");
    await view("Copy").click();
    await action("Actions for Copy").click();
    await action("Delete view").click();
    await confirm("Delete view");
    await expect(view("Active")).toBeEnabled();
    await expect(search).toHaveValue("");
    await page.setViewportSize({ width: 375, height: 800 });
    await view("Active").click();
    await expect(page.getByRole("menuitemradio")).toHaveText([
      "Active",
      "Archived",
      "Trash",
      "Beta",
    ]);
    await page.getByRole("menuitemradio", { name: "Beta" }).click();
    await expect(search).toHaveValue("beta");
    await expect(view("Beta")).toBeInViewport();
    await expect(
      page.getByRole("combobox", { name: /^(Issue|Project) view$/ }),
    ).toHaveCount(0);
    await expect(button("Display options")).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const type = resource === "issues" ? "ISSUE" : "PROJECT";
    const { workspaceCustomViews } = await graphqlRequest<{
      workspaceCustomViews: {
        edges: Array<{ node: { name: string; definition: unknown } }>;
      };
    }>(
      page.request,
      `query { workspaceCustomViews(first: 10, resourceType: ${type}) { edges { node { name definition { query filter orderBy { field } } } } } }`,
      {},
      headers,
    );
    expect(workspaceCustomViews.edges).toMatchObject([
      {
        node: {
          name: "Beta",
          definition: {
            query: "beta",
            orderBy: { field: "PRIORITY" },
            filter: resource === "issues" ? { priority: { $in: [0] } } : {},
          },
        },
      },
    ]);
  });
}

test("copies a different scope and keeps the current selection when managing another view", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Archived views");
  const headers = { "x-workspace": workspace.slug };
  const { projectCreate } = await graphqlRequest<{
    projectCreate: { id: string };
  }>(
    page.request,
    'mutation { projectCreate(input:{name:"Archived roadmap"}) { id } }',
    {},
    headers,
  );
  await graphqlRequest(
    page.request,
    "mutation ($id: ID!) { projectArchive(id:$id){id} }",
    { id: projectCreate.id },
    headers,
  );
  await page.goto("/workspaces/" + workspace.slug + "/projects");
  const view = (name: string) =>
    page.getByRole("button", { name: "View: " + name, exact: true });
  const row = (name: string) =>
    page.getByRole("menuitemradio", { name, exact: true });
  const action = (name: string) =>
    page.getByRole("menuitem", { name, exact: true });
  const link = page.getByRole("link", { name: "Archived roadmap" });
  const dialog = page.getByRole("dialog");
  await view("Active").click();
  await row("Archived").hover();
  await action("Actions for Archived").click();
  await expect(action("Delete view")).toHaveCount(0);
  await action("Duplicate view").click();
  await dialog.getByRole("textbox").fill("Past releases");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(view("Past releases")).toBeEnabled();
  await expect(link).toBeVisible();
  await page.reload();
  await view("Past releases").click();
  await row("Active").click();
  await expect(view("Active")).toBeEnabled();
  await expect(link).toHaveCount(0);
  await view("Active").click();
  await row("Past releases").click();
  await expect(link).toBeVisible();
  await view("Past releases").click();
  await row("Trash").click();
  await view("Trash").click();
  await row("Past releases").hover();
  await action("Actions for Past releases").click();
  await action("Delete view").click();
  await dialog.getByRole("button", { name: "Delete view" }).click();
  await expect(dialog).toBeHidden();
  await expect(view("Trash")).toBeEnabled();
  await expect(link).toHaveCount(0);
});

test("scrolls only the filter contents on narrow screens and collapses view actions", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Mobile filters");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/workspaces/" + workspace.slug + "/issues");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const search = button("Search and filter");
  const bar = page.locator('[data-slot="data-filter-views"]');
  const rail = bar.locator('[data-slot="data-filter-scroll"]');
  await expect(button("View: Active")).toBeEnabled();
  const initial = await bar.boundingBox();
  const icon = await search.boundingBox();
  await search.click();
  await page.getByRole("option", { name: "Priority", exact: true }).click();
  for (const name of ["Urgent", "High", "Medium", "Low"]) {
    await page.getByRole("option", { name, exact: true }).click();
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Priority" })).toBeHidden();
  await expect(rail).toContainText("+ 1 more");
  await search.click();
  await page.getByRole("option", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "In progress", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Status" })).toBeHidden();
  await expect(rail).toContainText("In progress");
  await expect(button("View actions")).toBeInViewport();
  expect((await bar.boundingBox())?.height).toBe(initial?.height);
  expect(
    await rail.evaluate((node) => node.scrollWidth > node.clientWidth),
  ).toBe(true);
  await rail.evaluate((node) => {
    node.scrollLeft = node.scrollWidth;
  });
  expect(await rail.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
  expect(await search.boundingBox()).toEqual(icon);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await button("View actions").click();
  await expect(
    page.getByRole("menuitem", { name: "Update view" }),
  ).toBeDisabled();
  await page.getByRole("menuitem", { name: "Reset view" }).click();
  await expect(button("View actions")).toBeHidden();
  await expect(rail).not.toContainText("In progress");
});

test("saves column visibility and order with the current view and resets unsaved edits", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Display preferences");
  const headers = { "x-workspace": workspace.slug };
  await graphqlRequest(
    page.request,
    'mutation { issueCreate(input:{title:"Display test"}){id} projectCreate(input:{name:"Roadmap", description:"Planning"}){id} }',
    {},
    headers,
  );
  const path = "/workspaces/" + workspace.slug;
  const display = page.getByRole("button", { name: "Display options" });
  const status = page.getByRole("columnheader", { name: "Status" });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const action = (name: string) =>
    page.getByRole("menuitem", { name, exact: true });
  const headersInOrder = () => page.getByRole("columnheader").allTextContents();
  async function editColumns() {
    await display.click();
    await page.getByRole("tab", { name: "Columns" }).click();
  }
  async function toggleStatus() {
    await editColumns();
    await page.getByRole("checkbox", { name: "Status" }).click();
    await page.keyboard.press("Escape");
  }
  async function switchTo(name: string) {
    await page.getByRole("button", { name: /^View: / }).click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
    await expect(button("View: " + name)).toBeVisible();
  }
  async function saveAs(name: string) {
    await button("Save").click();
    await action("Save as new view").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "View name" }).fill(name);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(button("View: " + name)).toBeEnabled();
  }
  await page.goto(path + "/issues");
  await expect(status).toBeVisible();
  const original = await headersInOrder();
  await editColumns();
  await button("Move Due date").dragTo(button("Move Status"));
  await expect.poll(async () => (await headersInOrder())[1]).toBe("Due date");
  await page.getByRole("checkbox", { name: "Status" }).click();
  await page.keyboard.press("Escape");
  await expect(status).toBeHidden();
  await expect(button("Reset view")).toBeVisible();
  const saved = await headersInOrder();
  await saveAs("Schedule");
  await expect(button("Reset view")).toBeHidden();
  await switchTo("Active");
  await expect.poll(headersInOrder).toEqual(original);
  await switchTo("Schedule");
  await expect.poll(headersInOrder).toEqual(saved);
  await page.reload();
  await expect(button("View: Schedule")).toBeEnabled();
  await expect.poll(headersInOrder).toEqual(saved);
  await expect(button("Reset view")).toBeHidden();
  await toggleStatus();
  await expect(status).toBeVisible();
  await button("Reset view").click();
  await expect(status).toBeHidden();
  await editColumns();
  await button("Move Due date").press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await headersInOrder())[1]).toBe("Assignee");
  const updated = await headersInOrder();
  await button("Save").click();
  await action("Update view").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Update view" })
    .click();
  await expect(button("Reset view")).toBeHidden();
  await button("View: Schedule").click();
  await action("Actions for Schedule").click();
  await action("Duplicate view").click();
  await page.getByRole("textbox", { name: "View name" }).fill("Schedule copy");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(button("View: Schedule copy")).toBeEnabled();
  await switchTo("Active");
  await switchTo("Schedule copy");
  await expect.poll(headersInOrder).toEqual(updated);
  await page.setViewportSize({ width: 375, height: 812 });
  const card = page.getByRole("listitem").filter({ hasText: "Display test" });
  await expect(card).toHaveText(/Assignee.*Due date/);
  await expect(card).not.toContainText("Status");
  await editColumns();
  await expect(button("Move Due date")).toBeInViewport();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(path + "/projects");
  const project = page.getByRole("row").filter({ hasText: "Roadmap" });
  await expect(project).toContainText("Backlog");
  await editColumns();
  await button("Move Description").press("ArrowUp");
  await page.keyboard.press("Escape");
  await expect(project).toHaveText(/Planning.*Backlog/);
  await toggleStatus();
  await expect(project).not.toContainText("Backlog");
  await expect(project).toContainText("Planning");
  await saveAs("Planning");
  await switchTo("Active");
  await expect(project).toContainText("Backlog");
  await switchTo("Planning");
  await expect(project).not.toContainText("Backlog");
  await page.setViewportSize({ width: 375, height: 812 });
  const projectCard = page.getByRole("listitem").filter({ hasText: "Roadmap" });
  await expect(projectCard.locator('[data-list-slot="title"]')).toHaveText(
    "Roadmap",
  );
  await expect(projectCard.locator('[data-list-slot="field"]')).toHaveText([
    /Description.*Planning/,
  ]);
  await expect(
    projectCard.getByRole("button", { name: "Open row actions" }),
  ).toBeVisible();
});
