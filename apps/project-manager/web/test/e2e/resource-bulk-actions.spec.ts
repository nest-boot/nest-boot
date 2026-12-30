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
  await expect(page.locator('[data-slot="toast-action"]')).toHaveCount(0);
  await page.goto(page.url().replace(/\/issues.*$/, "/settings"));
  await page
    .getByRole("link", { name: "Background jobs", exact: true })
    .click();
  await expect(page).toHaveURL(/\/settings\/jobs$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Background jobs" }),
  ).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Name", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Queue" })).toBeVisible();
  const search = page.getByRole("combobox", { name: "Search job names" });
  await search.click();
  await page.getByRole("option", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Failed", exact: true }).click();
  await page.keyboard.press("Escape");
  const row = page.getByRole("row").filter({ hasText: "issue-bulk-update" });
  await expect(row.getByText("bulk", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Progress" }),
  ).toHaveCount(0);
  const badge = row.getByText("Failed", { exact: true });
  const ring = badge.getByRole("progressbar");
  await expect(ring).toHaveAttribute("aria-valuenow", "100");
  await expect(row).not.toContainText("100%");
  const tooltip = page.getByRole("tooltip", { name: "100%" });
  await badge.hover();
  await expect(tooltip).toBeVisible();
  await search.hover();
  await expect(tooltip).toBeHidden();
  await badge.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await search.click();
  await page.getByRole("option", { name: "Queue", exact: true }).click();
  const queue = page.getByRole("textbox", { name: "Queue", exact: true });
  await queue.fill("bulk");
  await queue.press("Enter");
  await page.keyboard.press("Escape");
  await search.fill("issue-bulk-archive");
  await search.press("Enter");
  await expect(row).toHaveCount(0);
  await search.fill("issue-bulk-update");
  await search.press("Enter");
  await expect(row).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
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
  await expect(page.getByRole("button", { name: "Bulk history" })).toHaveCount(
    0,
  );
  function holdResponse() {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    return { promise, release };
  }
  const submission = holdResponse();
  const status = holdResponse();
  let writes = 0;
  await page.route("**/api/graphql", async (route) => {
    const { operationName, variables } = route.request().postDataJSON();
    if (operationName === "IssueBulkArchive") {
      writes++;
      await submission.promise;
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
      await status.promise;
      return route.fulfill({
        json: {
          data: {
            job: {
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
  const screen = page.locator('[data-slot="page"]');
  try {
    await expect(screen).toHaveAttribute("inert", "");
    await expect(screen).toHaveAttribute("aria-busy", "true");
    submission.release();
    await expect(page.getByText("Bulk operation submitted.")).toBeVisible();
    await expect(screen).not.toHaveAttribute("inert");
    const search = page.getByRole("combobox", { name: "Search issues" });
    await search.focus();
    await expect(search).toBeFocused();
    await expect(page.locator('[data-slot="toast-action"]')).toHaveCount(0);
  } finally {
    submission.release();
    status.release();
  }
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

test.describe("Touch", () => {
  test.use({ hasTouch: true });

  test("shows queued jobs from settings and refreshes progress on mobile", async ({
    page,
  }) => {
    await signInAsE2eAdministrator(page);
    const { slug } = await createWorkspaceByApi(page, "Job status");
    let progress = 0;
    const id = crypto.randomUUID();
    await page.route("**/api/graphql", async (route) => {
      const body = route.request().postDataJSON();
      if (body.operationName !== "WorkspaceJobs") return route.continue();
      expect(route.request().headers()["x-workspace"]).toBe(slug);
      expect(body.variables.filter).not.toHaveProperty("queue");
      const node = {
        id,
        name: "project-bulk-archive",
        queue: "bulk",
        createdAt: "2026-12-20T12:30:00.000Z",
        status:
          progress === 100 ? "COMPLETED" : progress ? "ACTIVE" : "WAITING",
        progress,
      };
      await route.fulfill({
        json: {
          data: {
            currentWorkspace: {
              jobs: {
                edges: [{ node }],
                pageInfo: { hasNextPage: false, endCursor: null },
              },
            },
          },
        },
      });
    });
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto("/workspaces/" + slug + "/settings");
    await page
      .getByRole("link", { name: "Background jobs", exact: true })
      .click();
    await expect(
      page.getByText("project-bulk-archive", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("bulk", { exact: true })).toBeVisible();
    await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
    await expect(page.getByText("Progress", { exact: true })).toHaveCount(0);
    const ring = page.getByRole("progressbar", { name: "Progress" });
    await expect(ring).toHaveAttribute("aria-valuenow", "0");
    await expect(page.getByText("0%", { exact: true })).toBeHidden();
    await page.getByText("Waiting", { exact: true }).tap();
    await expect(page.getByRole("tooltip")).toHaveText("0%");
    await page.getByText("Waiting", { exact: true }).tap();
    await expect(page.getByRole("tooltip")).toBeHidden();
    progress = 54;
    await expect(ring).toHaveAttribute("aria-valuenow", "54");
    await page.getByText("In progress", { exact: true }).tap();
    await expect(page.getByRole("tooltip")).toHaveText("54%");
    progress = 100;
    await expect(ring).toHaveAttribute("aria-valuenow", "100");
    await expect(page.getByText("Completed", { exact: true })).toBeVisible();
    await expect(page.getByRole("tooltip")).toHaveText("100%");
  });
});
