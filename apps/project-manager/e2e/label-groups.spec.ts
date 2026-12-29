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
      page.getByText("Single select", { exact: true }),
    ).toBeVisible();
    for (const label of ["Browser", "Mobile"]) {
      await button("Create").click();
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
    await button("Create").click();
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
  await button("Move labels (1)").click();
  await expect(select).not.toBeChecked();
  await select.click();
  await page.getByRole("combobox", { name: "Move to" }).click();
  await page.getByRole("option", { name: "Browsers" }).click();
  await button("Move labels (1)").click();
  await expect(select).not.toBeChecked();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const action of ["Archive", "Restore", "Ungroup"]) {
    await group.getByRole("button", { name: action, exact: true }).click();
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
