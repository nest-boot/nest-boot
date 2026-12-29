import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import type { Page } from "@playwright/test";

async function openIssues(page: Page) {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Bulk issues");
  const issues = await graphqlRequest<Record<string, { id: string }>>(
    page.request,
    'mutation { first:issueCreate(input:{title:"Design"}){id} second:issueCreate(input:{title:"Build"}){id} third:issueCreate(input:{title:"Review"}){id} }',
    {},
    { "x-workspace": workspace.slug },
  );
  await page.goto("/workspaces/" + workspace.slug + "/issues");
  return issues;
}

test("keeps selection across layouts and archives only the chosen issues", async ({
  page,
}) => {
  const issues = await openIssues(page);
  const writes: Array<unknown> = [];
  page.on("request", (request) => {
    if (request.postData()?.includes("IssueBulkArchive")) {
      writes.push(request.postDataJSON().variables.filter);
    }
  });
  const bar = page.getByRole("group", { name: "Bulk actions" });
  const checks = page.getByRole("checkbox", {
    name: "Select row",
    exact: true,
  });
  await expect(checks).toHaveCount(3);
  await checks.first().press("Space");
  const all = bar.getByRole("checkbox");
  await expect(all).toHaveAttribute("aria-checked", "mixed");
  await all.click();
  await expect(bar.getByText("3 selected")).toBeVisible();
  await checks.last().click();
  await expect(bar.getByText("2 selected")).toBeVisible();
  await expect(bar.getByRole("switch")).toHaveCount(0);
  await expect(checks).toHaveCount(3);
  await expect(checks.last()).not.toBeChecked();
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expect(checks).toHaveCount(3);
  await bar.getByRole("button", { name: "2 selected" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Select all 3 on page" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const archive = async () => {
    await bar.getByRole("button", { name: "Actions", exact: true }).click();
    await page.getByRole("menuitem", { name: "Archive", exact: true }).click();
  };
  await archive();
  const dialog = page.getByRole("alertdialog", { name: "Archive 2 items?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(writes).toEqual([]);
  await archive();
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(bar).toBeHidden();
  await expect(checks).toHaveCount(1);
  expect(writes).toEqual([
    { id: { $in: [issues.third.id, issues.second.id] } },
  ]);
  await expect(
    page.getByRole("link", { name: "Design", exact: true }),
  ).toBeVisible();
});

test("shows failed jobs in history after reload without a retry action", async ({
  page,
}) => {
  await openIssues(page);
  await page.route("**/api/graphql", (route) => {
    const body = route.request().postDataJSON();
    if (body.operationName !== "IssueBulkUpdate") return route.continue();
    body.variables.input = { statusId: crypto.randomUUID() };
    return route.continue({ postData: JSON.stringify(body) });
  });
  await page
    .getByRole("checkbox", { name: "Select row", exact: true })
    .first()
    .click();
  await page
    .getByRole("group", { name: "Bulk actions" })
    .getByRole("button", { name: "Actions", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Priority", exact: true }).click();
  await page.getByRole("menuitem", { name: "High", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("Bulk operation failed.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Bulk history", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Bulk history" });
  await dialog.getByRole("checkbox", { name: "Failed jobs only" }).click();
  await expect(dialog.getByRole("listitem")).toContainText("Failed");
  await expect(dialog.getByText("100%")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Retry" })).toHaveCount(0);
});

test("moves a page of projects to trash and restores them from the mobile menu", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Bulk projects");
  await graphqlRequest(
    page.request,
    'mutation { a: projectCreate(input:{name:"Roadmap"}){id} b: projectCreate(input:{name:"Release"}){id} }',
    {},
    { "x-workspace": workspace.slug },
  );
  await page.goto("/workspaces/" + workspace.slug + "/projects");
  const checks = page.getByRole("checkbox", {
    name: "Select row",
    exact: true,
  });
  const bar = page.getByRole("group", { name: "Bulk actions" });
  const apply = async (name: string) => {
    await bar.getByRole("button", { name: "Actions", exact: true }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name, exact: true })
      .click();
    await expect(bar).toBeHidden();
    await expect(checks).toHaveCount(0);
  };
  await expect(checks).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Select all rows" }).click();
  await apply("Move to trash");
  await page.getByRole("button", { name: /^View: / }).click();
  await page.getByRole("menuitemradio", { name: "Trash", exact: true }).click();
  await expect(checks).toHaveCount(2);
  await page.setViewportSize({ width: 320, height: 620 });
  await expect(page.locator('[data-slot="data-table-list"]')).toBeVisible();
  await checks.first().click();
  await bar.getByRole("button", { name: "1 selected" }).click();
  await page.getByRole("menuitem", { name: "Select all 2 on page" }).click();
  await expect(bar.getByText("2 selected")).toBeVisible();
  await apply("Restore");
});

async function openPagedIssues(page: Page) {
  const writes: Array<unknown> = [];
  const reads: Array<unknown> = [];
  await page.route("**/api/graphql", async (route) => {
    const body = route.request().postDataJSON();
    const { operationName, variables } = body;
    if (operationName === "WorkspaceIssueList") {
      variables.first = 2;
      return route.continue({ postData: JSON.stringify(body) });
    }
    if (operationName === "WorkspaceIssueSelection") {
      reads.push(variables);
    }
    if (operationName === "IssueBulkArchive") writes.push(variables.filter);
    return route.continue();
  });
  const issues = await openIssues(page);
  const checks = page.getByRole("checkbox", {
    name: "Select row",
    exact: true,
  });
  const bar = page.getByRole("group", { name: "Bulk actions" });
  await expect(checks).toHaveCount(2);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(checks).toHaveCount(1);
  await checks.first().click();
  await bar.getByRole("button", { name: "1 selected" }).click();
  await page
    .getByRole("menuitem", { name: "Select all matching items" })
    .click();
  await expect(bar.getByText("All matching items selected")).toBeVisible();
  expect(reads).toHaveLength(0);
  return {
    issues,
    checks,
    bar,
    writes,
    reads,
    archive: bar.getByRole("button", { name: "Archive", exact: true }),
  };
}

test("unchecking after select all drops every other page before writing", async ({
  page,
}) => {
  const { issues, checks, bar, writes, reads, archive } =
    await openPagedIssues(page);
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(checks).toHaveCount(2);
  await expect(checks.first()).toBeChecked();
  await expect(checks.last()).toBeChecked();
  await checks.last().click();
  await expect(bar.getByText("1 selected")).toBeVisible();
  await expect(bar.getByRole("checkbox")).toHaveAttribute(
    "aria-checked",
    "mixed",
  );
  await expect(checks.first()).toBeChecked();
  await expect(checks.last()).not.toBeChecked();
  await archive.click();
  await page
    .getByRole("alertdialog", { name: "Archive 1 item?" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(bar).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Design", exact: true }),
  ).toBeVisible();
  expect(writes).toEqual([{ id: { $in: [issues.third.id] } }]);
  expect(reads).toHaveLength(0);
});

test("submits one selection for all matches without loading any other page", async ({
  page,
}) => {
  const { checks, bar, writes, reads, archive } = await openPagedIssues(page);
  await archive.click();
  const dialog = page.getByRole("alertdialog", {
    name: "Archive · All matching items?",
  });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(bar.getByText("All matching items selected")).toBeVisible();
  expect(writes).toEqual([]);
  await archive.click();
  await dialog.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(bar).toBeHidden();
  await expect(checks).toHaveCount(0);
  await expect(page.getByText("Bulk operation completed.")).toBeVisible();
  expect(writes).toEqual([{ id: { $ne: null } }]);
  expect(reads).toHaveLength(0);
});

test("reports failure without replaying an interrupted operation", async ({
  page,
}) => {
  await openIssues(page);
  let writes = 0;
  await page.route("**/api/graphql", (route) => {
    const { operationName, variables } = route.request().postDataJSON();
    if (operationName === "IssueBulkArchive") {
      writes++;
      return route.fulfill({
        json: {
          data: {
            bulk: {
              job: { id: crypto.randomUUID(), status: "WAITING", progress: 0 },
            },
          },
        },
      });
    }
    if (operationName === "BulkStatus") {
      return route.fulfill({
        json: {
          data: {
            workspaceJob: {
              id: variables.id,
              status: "FAILED",
              progress: 2,
            },
          },
        },
      });
    }
    return route.continue();
  });
  await page.getByRole("checkbox", { name: "Select all rows" }).click();
  await page
    .getByRole("group", { name: "Bulk actions" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(page.getByText(/Bulk operation failed/)).toHaveText(
    "Bulk operation failed.",
  );
  expect(writes).toBe(1);
});

test("clears all-page selection when search changes, even for a row that stays visible", async ({
  page,
}) => {
  const { checks, bar, writes } = await openPagedIssues(page);
  const search = page.getByRole("combobox", { name: "Search issues" });
  await search.fill("Design");
  await search.press("Enter");
  await expect(page.getByRole("button", { name: "Reset view" })).toBeVisible();
  await expect(bar).toBeHidden();
  await expect(checks).toHaveCount(1);
  await expect(checks.first()).not.toBeChecked();
  expect(writes).toEqual([]);
});
