import { expect, test } from "@playwright/test";
import { chooseScheduleOption } from "./utils/cycle-settings.js";
import { issueAction } from "./utils/issue-table.js";
import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";

import { graphqlRequest } from "./utils/graphql";
import { addListFilter } from "./utils/data-filter";

test("invalid system account search stays editable", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  await page.goto("/admin/system-accounts");
  const search = page.getByRole("combobox", {
    name: "Search system accounts",
    exact: true,
  });
  await search.fill("(");
  await search.press("Enter");
  const invalid = page.getByText("Check your search or filters and try again.");
  await expect(invalid).toBeVisible();
  await search.clear();
  await search.press("Enter");
  await expect(invalid).toBeHidden();
});

test("preserves a triage draft when a poll fails", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Review triage");
  await graphqlRequest(
    page.request,
    "mutation { workspaceSettingsUpdate(input:{triageEnabled:true}){settings{triageEnabled}} }",
    {},
    { "x-workspace": w.slug },
  );
  await page.clock.install();
  await page.goto("/workspaces/" + w.slug + "/triage");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const title = page.getByLabel("Title", { exact: true });
  await title.fill("draft for review");
  let hit = 0;
  await page.route("**/api/graphql", (route) => {
    if (
      route.request().postDataJSON()?.operationName === "WorkspaceTriage" &&
      ++hit % 2 === 1
    ) {
      return route.fulfill({ status: 503, body: "unavailable" });
    }
    return route.continue();
  });
  // Polling continues behind the modal. Retry becomes interactive after dismissal.
  const retry = page.getByText("Retry", { exact: true });
  const dialog = page.getByRole("dialog", { name: "Send to triage" });
  await page.clock.fastForward(31_000);
  await expect(retry).toBeAttached();
  await expect(title).toHaveValue("draft for review");
  await page.clock.fastForward(31_000);
  await expect(retry).not.toBeAttached();
  await expect(title).toHaveValue("draft for review");
  await page.clock.fastForward(31_000);
  await expect(retry).toBeAttached();
  await expect(title).toHaveValue("draft for review");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "View: Ready (0)" }),
  ).toBeVisible();
  await expect.poll(() => hit).toBe(4);
});

test("retries only the read after deleting a label", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Review labels");
  await page.goto("/workspaces/" + w.slug + "/settings/issue-labels");
  await page.getByRole("button", { name: "Create label", exact: true }).click();
  await page.getByLabel("Label name").fill("Review demo");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const item = page.getByRole("listitem").filter({ hasText: "Review demo" });
  await item.getByRole("button", { name: "Actions for Review demo" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  let deletes = 0;
  let fail = true;
  await page.route("**/api/graphql", (route) => {
    const operation = route.request().postDataJSON()?.operationName;
    if (operation === "IssueLabelDelete") deletes++;
    if (operation === "WorkspaceIssueLabels" && fail) {
      fail = false;
      return route.fulfill({ status: 503, body: "unavailable" });
    }
    return route.continue();
  });
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(
    page.getByText(
      "Saved successfully, but the latest data could not be loaded.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Could not delete the label.")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Actions for Type" }),
  ).toBeVisible();
  await expect(item).toHaveCount(0);
  expect(deletes).toBe(1);
});

test("restores a label beyond the first page after reload", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Many labels");
  const h = { "x-workspace": w.slug };
  const docs = Array.from(
    { length: 31 },
    (_, i) =>
      "a" +
      i +
      ':issueLabelCreate(input:{name:"Label' +
      i +
      '",color:"#2563eb"}){id}',
  ).join(" ");
  await graphqlRequest(page.request, "mutation{" + docs + "}", {}, h);
  const { issueLabels } = await graphqlRequest<{
    issueLabels: { edges: Array<{ node: { name: string; id: string } }> };
  }>(page.request, "query{issueLabels(first:31){edges{node{id name}}}}", {}, h);
  const last = issueLabels.edges[30].node;
  await page.goto("/workspaces/" + w.slug + "/issues");
  await page.getByRole("button", { name: "Load more labels" }).click();
  await addListFilter(page, "Label", last.name);
  await expect(
    page.getByRole("button", { name: "Label contains " + last.name }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Load more labels" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Label contains " + last.name }),
  ).toBeVisible();
});

test("keeps an issue draft and restores search from the detail breadcrumb", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Review return");
  await page.goto("/workspaces/" + w.slug + "/issues");
  const create = page.getByRole("button", { name: "Create", exact: true });
  const title = page.getByLabel("Title", { exact: true });
  await create.click();
  await title.fill("Demo");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await issueAction(page, 1, "Edit");
  await title.fill("unsaved draft");
  await expect(create).toHaveCount(0);
  await expect(title).toHaveValue("unsaved draft");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const search = page.getByLabel("Search issues", { exact: true });
  await search.fill("Demo");
  await search.press("Enter");
  await expect(page).toHaveURL(/query=Demo/);
  await page.getByRole("link", { name: "Demo", exact: true }).click();
  await page.locator('[data-slot="breadcrumb-action"]').click();
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("Demo");
});

test("keeps the current project view visible on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Mobile review");
  const h = { "x-workspace": w.slug };
  const { projectCreate } = await graphqlRequest<{
    projectCreate: { id: string };
  }>(
    page.request,
    'mutation { projectCreate(input:{name:"Review project"}){ id } }',
    {},
    h,
  );
  await graphqlRequest(
    page.request,
    "mutation ($id: ID!) { projectArchive(id: $id) { id } }",
    { id: projectCreate.id },
    h,
  );
  await page.goto("/workspaces/" + w.slug + "/projects");
  await page.getByRole("button", { name: /^View: / }).click();
  await page.getByRole("menuitemradio", { name: "Archived" }).click();
  await expect(
    page.getByRole("link", { name: "Review project" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^View: / })).toContainText(
    "Archived",
  );
});

test("caps text filter input at the schema limit", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Search and filter" }).click();
  await page.getByRole("option", { name: "Name", exact: true }).click();
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await name.fill("x".repeat(256));
  await name.press("Enter");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /Name is x{255}$/ }),
  ).toBeVisible();
});

test("locks cycle settings and discard while saving", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Settings review");
  await page.goto("/workspaces/" + w.slug + "/settings/cycles");
  const main = page.getByRole("main");
  const toggle = main.getByRole("switch", { name: "Enable cycles" });
  await toggle.click();
  await chooseScheduleOption(page, "Cycle duration", "3 weeks");
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/graphql", async (route) => {
    if (route.request().postDataJSON()?.operationName === "CycleSettingsUpdate")
      await hold;
    await route.continue();
  });
  const save = main.getByRole("button", { name: "Save", exact: true });
  await save.click();
  try {
    await expect(save).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(main.getByRole("button", { name: "Discard" })).toBeDisabled();
    await expect(toggle).toBeDisabled();
  } finally {
    release();
  }
  await expect(save).toBeHidden();
  await expect(toggle).toBeChecked();
});

test("keeps the issue creation actions in reach on a narrow screen and restores the list on cancel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await signInAsE2eAdministrator(page);
  const w = await createWorkspaceByApi(page, "Mobile issue creation");
  await page.goto(`/workspaces/${w.slug}/issues?query=launch`);
  const create = async () => {
    await page
      .getByRole("button", { name: "More actions", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Create", exact: true }).click();
  };
  await create();
  const dialog = page.getByRole("dialog", { name: "New issue" });
  const title = dialog.getByLabel("Title", { exact: true });
  await title.fill("Draft");
  await dialog
    .getByRole("combobox", { name: "Parent issue" })
    .scrollIntoViewIfNeeded();
  await expect(
    dialog.getByRole("button", { name: "Create", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  expect(
    await dialog
      .locator("form")
      .evaluate((form) => form.scrollWidth <= form.clientWidth),
  ).toBe(true);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Search issues", { exact: true })).toHaveValue(
    "launch",
  );
  await create();
  await expect(title).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
