import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { addListFilter } from "./utils/data-filter.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";

for (const kind of ["issue", "project"]) {
  test(`organizes and assigns workspace ${kind} labels`, async ({ page }) => {
    await signInAsE2eAdministrator(page);
    const w = await createWorkspaceByApi(page, kind + " groups");
    const headers = { "x-workspace": w.slug };
    const base = "/workspaces/" + w.slug;
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await page.goto(base + "/settings/" + kind + "-labels");
    await button("Create group").click();
    await page.getByLabel("Label name").fill("Platform");
    await button("Create").click();
    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Platform" })
        .getByText("Single select", { exact: true }),
    ).toBeVisible();
    for (const label of ["Browser", "Mobile"]) {
      await button("Create label").click();
      await page.getByLabel("Label name").fill("Platform/" + label);
      await button("Create").click();
      await expect(
        page.getByRole("checkbox", { name: "Select " + label }),
      ).toBeVisible();
    }
    const { selectedWorkspace } = await graphqlRequest<{
      selectedWorkspace: {
        issueStatuses: { edges: Array<{ node: { id: string } }> };
      };
    }>(
      page.request,
      "query{selectedWorkspace{issueStatuses(first:1){edges{node{id}}}}}",
      {},
      headers,
    );
    const { resource } = await graphqlRequest<{ resource: { id: string } }>(
      page.request,
      kind === "issue"
        ? 'mutation($status:ID!){resource:issueCreate(input:{title:"Check selection",statusId:$status}){id}}'
        : 'mutation{resource:projectCreate(input:{name:"Check selection"}){id}}',
      kind === "issue"
        ? { status: selectedWorkspace.issueStatuses.edges[0].node.id }
        : {},
      headers,
    );
    await page.goto(base + "/" + kind + "s/" + resource.id);
    const picker = button(kind === "issue" ? "Add labels" : "Edit labels");
    await picker.click();
    const check = (name: string) =>
      page.getByRole("checkbox", { name, exact: true });
    await expect(check("Platform")).toHaveCount(0);
    await check("Browser").click();
    await check("Mobile").click();
    await expect(check("Browser")).not.toBeChecked();
    await expect(check("Mobile")).toBeChecked();
    if (kind === "issue") await page.keyboard.press("Escape");
    await button("Save").click();
    await expect(button("Save")).toHaveCount(0);
    await expect(picker).toBeVisible();
    await page.goto(base + "/" + kind + "s");
    await addListFilter(page, "Label group", "Platform");
    await expect(
      page.getByText("Check selection", { exact: true }).first(),
    ).toBeVisible();
    await button("Display options").click();
    await expect(page.getByRole("tab")).toHaveText(["Sort", "Columns"]);
    await page.getByRole("tab", { name: "Columns" }).click();
    const column = page.getByRole("combobox", {
      name: "Label column",
      exact: true,
    });
    await column.click();
    await page.getByRole("option", { name: "Platform", exact: true }).click();
    await expect(column).toContainText("Platform");
    await page.keyboard.press("Escape");
    const chip = page.getByText("Mobile", { exact: true });
    await expect(chip).toBeVisible();
    await button("Save").click();
    await page.getByRole("menuitem", { name: "Save as new view" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "View name" }).fill("Platforms");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await button("View: Platforms").click();
    await page
      .getByRole("menuitemradio", { name: "Active", exact: true })
      .click();
    await expect(chip).toHaveCount(0);
    await button("View: Active").click();
    await page
      .getByRole("menuitemradio", { name: "Platforms", exact: true })
      .click();
    await expect(chip).toBeVisible();
    await page.reload();
    await expect(button("View: Platforms")).toBeEnabled();
    await expect(chip).toBeVisible();
    await expect(page.getByRole("heading", { name: "Mobile · 1" })).toHaveCount(
      0,
    );
    if (kind === "issue") {
      await expect(
        page.locator("footer").getByText("1 issue", { exact: true }),
      ).toBeVisible();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByText("Check selection", { exact: true }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("moves, archives and ungroups existing labels", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Manage groups");
  await page.goto("/workspaces/" + workspace.slug + "/settings/issue-labels");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  for (const label of ["Chrome", "Safari"]) {
    await button("Create label").click();
    await page.getByLabel("Label name").fill(label);
    await button("Create").click();
    await expect(
      page.getByRole("checkbox", { name: "Select " + label }),
    ).toBeVisible();
  }
  for (const label of ["Chrome", "Safari"]) {
    await page.getByRole("checkbox", { name: "Select " + label }).click();
  }
  await button("Create group").click();
  await page.getByLabel("Label name").fill("Browsers");
  await button("Create").click();
  const group = page.getByRole("listitem").filter({ hasText: "Multi-select" });
  await expect(group).toContainText("Browsers");
  const select = page.getByRole("checkbox", { name: "Select Safari" });
  await select.click();
  await button("Move labels").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Move labels" })
    .click();
  await expect(select).not.toBeChecked();
  await select.click();
  await button("Move labels").click();
  await page.getByRole("combobox", { name: "Move to" }).click();
  await page.getByRole("option", { name: "Browsers" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Move labels" })
    .click();
  await expect(select).not.toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const action of ["Archive", "Restore", "Ungroup"]) {
    await group.getByRole("button", { name: "Actions for Browsers" }).click();
    await page.getByRole("menuitem", { name: action, exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: action, exact: true })
      .click();
    if (action === "Archive")
      await expect(page.getByText("Archived", { exact: true })).toHaveCount(3);
    else
      await expect(page.getByText("Archived", { exact: true })).toHaveCount(0);
  }
  await expect(group).toHaveCount(0);
  await expect(select).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Select Chrome" }),
  ).toBeVisible();
});

test("searches and assigns existing labels without creating them in the issue draft", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Label drafts");
  const headers = { "x-workspace": w.slug };
  const { issueCreate, issueLabelCreate } = await graphqlRequest<{
    issueCreate: { id: string };
    issueLabelCreate: { id: string };
  }>(
    page.request,
    'mutation{issueCreate(input:{title:"Triage report"}){id} issueLabelCreate(input:{name:"Support"}){id} feedback:issueLabelCreate(input:{name:"Product feedback"}){id}}',
    {},
    headers,
  );
  const updates: Array<unknown> = [];
  page.on("request", (request) => {
    if (
      request.url().endsWith("/api/graphql") &&
      request.method() === "POST" &&
      request.postDataJSON().operationName === "IssueUpdate"
    )
      updates.push(request.postDataJSON().variables.input);
  });
  await page.goto("/workspaces/" + w.slug + "/issues/" + issueCreate.id);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const picker = button("Add labels");
  const popup = page.getByRole("dialog", { name: "Labels" });
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  const search = popup.getByRole("combobox", { name: "Search labels" });
  const chip = page.getByRole("list", { name: "Labels" });
  await picker.click();
  await expect(popup.getByRole("heading")).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.fill("supp");
  await expect(
    popup.getByRole("checkbox", { name: "Product feedback" }),
  ).toHaveCount(0);
  await popup.getByRole("checkbox", { name: "Support" }).check();
  await page.keyboard.press("Escape");
  await expect(chip).toContainText("Support");
  await title.fill("Search report");
  await button("Save").click();
  await expect(button("Save")).toHaveCount(0);
  expect(updates).toEqual([
    { title: "Search report", labelIdsToAdd: [issueLabelCreate.id] },
  ]);
  await chip.getByText("Support").hover();
  await expect(button("Remove Support")).toHaveCSS("pointer-events", "auto");
  await button("Remove Support").click();
  await expect(chip).toHaveCount(0);
  await button("Discard").click();
  await expect(chip).toContainText("Support");
  await page.setViewportSize({ width: 390, height: 844 });
  await picker.click();
  await expect(search).toHaveAttribute("placeholder", "Search labels");
  await expect(button("Add new label")).toHaveCount(0);
  await search.fill("Missing label");
  await search.press("Enter");
  await expect(popup.getByText("No matching labels")).toBeVisible();
  await expect(button("Save")).toHaveCount(0);
  await search.fill("feedback");
  await popup.getByRole("checkbox", { name: "Product feedback" }).check();
  await page.keyboard.press("Escape");
  await button("Save").click();
  await expect(button("Save")).toHaveCount(0);
  await page.reload();
  await expect(chip).toContainText("Product feedback");
  await chip.getByText("Support").hover();
  await button("Remove Support").click();
  await button("Save").click();
  await expect(button("Save")).toHaveCount(0);
  expect(updates.at(-1)).toEqual({ labelIdsToRemove: [issueLabelCreate.id] });
  await page.reload();
  await expect(chip).toHaveText("Product feedback");
});

test("filters branches, selects matching children and edits labels in place", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Inline labels");
  await graphqlRequest(
    page.request,
    `mutation {
   group: issueLabelCreate(input:{name:"Platform",isGroup:true}){id}
   web: issueLabelCreate(input:{name:"Browser",parentName:"Platform"}){id}
   app: issueLabelCreate(input:{name:"Mobile",parentName:"Platform"}){id}
   standalone: issueLabelCreate(input:{name:"Urgent"}){id}
 }`,
    {},
    { "x-workspace": w.slug },
  );
  await page.goto("/workspaces/" + w.slug + "/settings/issue-labels");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) =>
    page.getByRole("textbox", { name, exact: true });
  const check = (name: string) =>
    page.getByRole("checkbox", { name, exact: true });
  await button("Collapse Platform").click();
  await expect(check("Select Browser")).toHaveCount(0);
  const search = page.getByRole("combobox", { name: "Search labels" });
  await search.fill("brow");
  await expect(button("Collapse Platform")).toBeVisible();
  await expect(check("Select Mobile")).toHaveCount(0);
  await check("Select labels in Platform").click();
  await expect(check("Select Browser")).toBeChecked();
  await expect(page.getByText("1 selected")).toBeVisible();
  await search.fill("");
  await search.press("Escape");
  await expect(check("Select Browser")).not.toBeChecked();
  await check("Select Mobile").click();
  await expect(check("Select labels in Platform")).toHaveAttribute(
    "aria-checked",
    "mixed",
  );
  await expect(check("Select Browser")).toBeVisible();
  await button("1 selected").click();
  await page.getByRole("menuitem", { name: "Unselect all" }).click();
  await button("Rename Browser").click();
  await field("Rename Browser").fill("Discard");
  await field("Rename Browser").press("Escape");
  await expect(button("Rename Browser")).toBeVisible();
  await button("Rename Browser").click();
  await field("Rename Browser").fill("Mobile");
  await field("Rename Browser").press("Enter");
  await expect(field("Rename Browser")).toHaveAttribute("aria-invalid", "true");
  await expect(field("Rename Browser")).toHaveValue("Mobile");
  await field("Rename Browser").fill("Web");
  await field("Rename Browser").press("Enter");
  await expect(button("Rename Web")).toBeVisible();
  await button("Description for Web").click();
  await field("Description for Web").fill("Desktop browsers");
  await field("Description for Web").blur();
  await expect(button("Description for Web")).toHaveText("Desktop browsers");
  await button("Color for Web").click();
  await page.getByLabel("Color", { exact: true }).fill("#d15244");
  await button("Save").click();
  await expect(button("Color for Web").locator("svg")).toHaveAttribute(
    "fill",
    /^#d15244$/i,
  );
  await page.reload();
  await expect(button("Description for Web")).toHaveText("Desktop browsers");
  await search.click();
  await page.getByRole("option", { name: "Label group", exact: true }).click();
  await page.getByRole("option", { name: "Platform", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(check("Select Urgent")).toHaveCount(0);
  await expect(check("Select Web")).toBeVisible();
  await button("Name").click();
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveText([/Platform/, /Web/, /Mobile/]);
  await button("Actions for Platform").click();
  await page.getByRole("menuitem", { name: "Add label to group" }).click();
  const dialog = page.getByRole("dialog", { name: "Create label" });
  await expect(
    dialog.getByRole("combobox", { name: "Label group" }),
  ).toContainText("Platform");
  await dialog.getByLabel("Label name").fill("API");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(check("Select API")).toBeVisible();
  await expect(check("Select Urgent")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 670 });
  await expect(button("Actions for Platform")).toBeInViewport();
  await expect(check("Select Web")).toBeInViewport();
  const before = await check("Select Web").boundingBox();
  await check("Select Web").click();
  await expect(button("Move labels")).toBeInViewport();
  expect((await check("Select Web").boundingBox())?.y).toBe(before?.y);
  const count = button("1 selected").locator("[aria-live]");
  expect(await count.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await button("1 selected").click();
  await page.getByRole("menuitem", { name: "Unselect all" }).click();
  await expect(button("Move labels")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
