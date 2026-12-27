import { expect, test } from "@playwright/test";
import { issueAction } from "./utils/issue-table.js";
import { addListFilter, sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("uses the selected language for missing projects in the UI and GraphQL", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project translations");
  const id = crypto.randomUUID();
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh"));
  const query = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/graphql") &&
      request.postDataJSON()?.operationName === "WorkspaceProject",
  );
  await page.goto(`/workspaces/${workspace.slug}/projects/${id}`);
  const language = (await query).headers()["accept-language"];
  expect(language).toBe("zh");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh");
  await expect(page.getByText("找不到项目。", { exact: true })).toBeVisible();

  const response = await page.request.post("/api/graphql", {
    headers: { "x-workspace": workspace.slug, "accept-language": language },
    data: {
      query: "mutation ($id: ID!) { projectArchive(id: $id) { id } }",
      variables: { id },
    },
  });
  expect(await response.json()).toMatchObject({
    errors: [{ message: "找不到项目。" }],
  });
});

test("sets planned dates and evaluates overdue using the workspace day", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project calendar dates");
  const headers = { "x-workspace": workspace.slug };
  await graphqlRequest(
    page.request,
    'mutation ($id: ID!) { workspaceUpdate(id: $id, input: { timezone: "Asia/Singapore" }) { id } }',
    { id: workspace.id },
    headers,
  );
  await page.clock.setFixedTime(new Date("2027-03-14T16:30:00Z"));
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page
    .getByLabel("Project name", { exact: true })
    .fill("Calendar release");
  await page.getByRole("button", { name: "Set Start date to today" }).click();
  await expect(page.getByLabel("Start date", { exact: true })).toHaveValue(
    "2027-03-15",
  );
  await page.getByLabel("Target date", { exact: true }).fill("2027-03-14");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByText("The start date must be on or before the target date."),
  ).toBeVisible();
  await page.getByLabel("Target date", { exact: true }).fill("2027-03-15");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Calendar release" }),
  ).toBeVisible();
  await expect(page.locator('time[datetime="2027-03-15"]')).toHaveCount(2);
  await expect(page.getByText("Overdue", { exact: true })).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2027-03-15T16:00:00Z"));
  await page.reload();
  await expect(page.getByText("Overdue", { exact: true })).toBeVisible();
  const editProject = page.getByRole("button", {
    name: "Edit project",
    exact: true,
  });
  await expect(editProject).toHaveText("Edit");
  await editProject.click();
  await expect(page.getByLabel("Target date", { exact: true })).toHaveValue(
    "2027-03-15",
  );
  await page.getByLabel("Target date", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('time[datetime="2027-03-15"]')).toHaveCount(1);
  await expect(page.getByText("Overdue", { exact: true })).toHaveCount(0);
});

test("creates a workspace project and adds and removes issues", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project workspace");
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Project name", { exact: true }).fill("Product launch");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Product launch", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No issues in this project yet.")).toBeVisible();
  const projectUrl = page.url();

  await page.getByRole("link", { name: "Issues", exact: true }).click();
  async function addIssue(title: string) {
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    await page.getByRole("combobox", { name: "Project", exact: true }).click();
    await page
      .getByRole("option", { name: "Product launch", exact: true })
      .click();
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }

  await addIssue("Implement launch");
  await addIssue("Design launch");
  await page.goto(projectUrl);
  const issues = page.getByRole("table");
  await expect(issues.getByText("Implement launch")).toBeVisible();
  await expect(issues.getByText("Design launch")).toBeVisible();

  await page.getByRole("link", { name: "Issues", exact: true }).click();
  await issueAction(page, 2, "Edit #2");
  await page.getByRole("combobox", { name: "Project", exact: true }).click();
  await page.getByRole("option", { name: "No project", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(0);
  await page.goto(projectUrl);
  await expect(issues.getByText("Implement launch")).toBeVisible();
  await expect(issues.getByText("Design launch")).toHaveCount(0);
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(
    page.getByText("Resolve all open issues before archiving the project."),
  ).toBeVisible();
});

test("edits and archives a project, and restores it from archive and trash", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project recovery");
  const projectsUrl = `/workspaces/${workspace.slug}/projects`;
  await page.goto(projectsUrl);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Project name").fill("Recoverable project");
  await page.getByRole("combobox", { name: "Priority", exact: true }).click();
  await page.getByRole("option", { name: "Urgent", exact: true }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recoverable project" }),
  ).toBeVisible();
  await expect(page.getByText("Urgent", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await page.getByLabel("Project name").fill("Edited project");
  await page.getByRole("combobox", { name: "Priority", exact: true }).click();
  await page.getByRole("option", { name: "No priority", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Edited project", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No priority", { exact: true })).toBeVisible();
  await page.goto(projectsUrl);
  const project = page
    .getByRole("listitem")
    .filter({ hasText: "Edited project" });
  await project.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(project).toHaveCount(0);
  async function selectView(name: string) {
    await page.getByRole("combobox", { name: "Project view" }).click();
    await page.getByRole("option", { name, exact: true }).click();
  }
  await selectView("Archived projects");
  await project.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(project).toHaveCount(0);
  await selectView("Active projects");
  await expect(project).toBeVisible();
  await project.getByRole("button", { name: "Move to trash" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash" })
    .click();
  await expect(project).toHaveCount(0);
  await selectView("Trash");
  await project.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(project).toHaveCount(0);
  await selectView("Active projects");
  await expect(project).toContainText("Edited project");
});

test("issue and project pagination only requests the list", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Count and pagination");
  const headers = { "x-workspace": workspace.slug };
  const { selectedWorkspace } = await graphqlRequest<{
    selectedWorkspace: {
      issueStatuses: { edges: Array<{ node: { id: string } }> };
    };
  }>(
    page.request,
    "query { selectedWorkspace { issueStatuses(first: 1) { edges { node { id } } } } }",
    {},
    headers,
  );
  for (const name of ["First", "Second"]) {
    await graphqlRequest(
      page.request,
      `mutation ($project: ProjectCreateInput!, $issue: IssueCreateInput!) {
        projectCreate(input: $project) { id }
        issueCreate(input: $issue) { id }
      }`,
      {
        project: { name: `${name} project` },
        issue: {
          title: `${name} issue`,
          statusId: selectedWorkspace.issueStatuses.edges[0].node.id,
          priority: 0,
        },
      },
      headers,
    );
  }
  const operations: Array<{ name: string; after?: string }> = [];
  await page.route("**/api/graphql", async (route) => {
    const request = route.request().postDataJSON();
    operations.push({
      name: request.operationName,
      after: request.variables?.after,
    });
    if (
      ["WorkspaceIssueList", "WorkspaceProjects"].includes(
        request.operationName,
      )
    ) {
      // Exercise real pagination without creating thirty extra records per list.
      await route.continue({
        postData: JSON.stringify({
          ...request,
          query: request.query.replace("first: 30", "first: 1"),
        }),
      });
    } else {
      await route.continue();
    }
  });
  for (const { resource, list, count } of [
    {
      resource: "issues",
      list: "WorkspaceIssueList",
      count: "WorkspaceIssueCount",
    },
    {
      resource: "projects",
      list: "WorkspaceProjects",
      count: "WorkspaceProjectCount",
    },
  ]) {
    await page.goto(`/workspaces/${workspace.slug}/${resource}`);
    await expect(
      page.getByText(`2 ${resource}`, { exact: true }),
    ).toBeVisible();
    expect(operations.filter(({ name }) => name === count)).toHaveLength(1);
    await page
      .getByRole("button", {
        name: resource === "issues" ? "Next page" : "Next",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: resource === "issues" ? "Previous page" : "Previous",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(`2 ${resource}`, { exact: true }),
    ).toBeVisible();
    expect(operations.filter(({ name }) => name === list)).toEqual([
      { name: list, after: null },
      { name: list, after: expect.any(String) },
    ]);
    expect(operations.filter(({ name }) => name === count)).toHaveLength(1);
  }

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  for (const [resource, countLabel] of [
    ["issues", "2 个任务"],
    ["projects", "2 个项目"],
  ]) {
    await page.goto(`/workspaces/${workspace.slug}/${resource}`);
    await expect(page.getByText(countLabel, { exact: true })).toBeVisible();
  }
});

test("searches projects by full-text across name and description", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project search");
  const headers = { "x-workspace": workspace.slug };
  for (const input of [
    { name: "Search Engine", description: "PostgreSQL tsvector indexing" },
    { name: "Billing Portal", description: "Subscription invoices" },
  ]) {
    await graphqlRequest(
      page.request,
      "mutation ($input: ProjectCreateInput!) { projectCreate(input: $input) { id } }",
      { input },
      headers,
    );
  }
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await expect(page.getByText("2 projects", { exact: true })).toBeVisible();

  await expect(page.locator('[data-slot="page-primary-action"]')).toHaveText(
    "Create",
  );
  const rows = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: /Search Engine|Billing Portal/ }),
  });
  await expect(rows).toHaveText([/Billing Portal/, /Search Engine/]);
  await sortList(page, "Name", "Descending");
  await expect(rows).toHaveText([/Search Engine/, /Billing Portal/]);
  await page.getByLabel("Search projects", { exact: true }).fill("tsvector");
  await page.getByLabel("Search projects").press("Enter");
  await expect(page.getByText("1 project", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Search Engine", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Billing Portal", exact: true }),
  ).toHaveCount(0);
});

test("configures project statuses and uses them to edit and filter projects", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project status settings");
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page
    .getByRole("link", { name: "Project statuses", exact: true })
    .click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Status name" })
    .fill("Ready for review");
  await page
    .getByRole("checkbox", {
      name: "Projects can stay in this status indefinitely",
    })
    .check();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByText("Ready for review", { exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Projects", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Project name").fill("Status project");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("Backlog", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page
    .getByRole("option", { name: "Ready for review", exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit project", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Ready for review", { exact: true }),
  ).toBeVisible();

  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await addListFilter(page, "Status", "Backlog");
  await expect(page.getByRole("link", { name: "Status project" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Clear filters" }).click();
  await addListFilter(page, "Status", "Ready for review");
  await expect(
    page.getByRole("link", { name: "Status project" }),
  ).toBeVisible();
});

test("manages project labels and uses them to filter the project list", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project label settings");
  const projectsUrl = `/workspaces/${workspace.slug}/projects`;
  await page.goto(projectsUrl);
  const settings = page.getByRole("link", {
    name: "Project labels",
    exact: true,
  });
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await settings.click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Label name", { exact: true }).fill("Platform team");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("Platform team", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Projects", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page
    .getByLabel("Project name", { exact: true })
    .fill("Platform release");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Edit labels", exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Platform team", exact: true })
    .check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit labels", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Platform team", { exact: true })).toBeVisible();

  await page.goto(projectsUrl);
  await addListFilter(page, "Label", null);
  await expect(
    page.getByText("No matching results", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await addListFilter(page, "Label", "Platform team");
  await expect(
    page.getByRole("link", { name: "Platform release", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await settings.click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Platform team", { exact: true })).toHaveCount(0);
});

test("keeps the former leader until explicitly removed", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project membership");
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Project name", { exact: true }).fill("Member launch");
  const leader = page.getByRole("combobox", { name: "Project leader" });
  const member = page.getByRole("checkbox", { name: "E2E Administrator" });
  await expect(member).toBeVisible();
  await leader.click();
  await page.getByRole("option", { name: "E2E Administrator" }).click();
  await expect(member).toBeChecked();
  await expect(member).toBeDisabled();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const details = page.locator("dl").filter({ hasText: "Project members" });
  await expect(
    details.getByText("E2E Administrator", { exact: true }),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await leader.click();
  await page.getByRole("option", { name: "No leader" }).click();
  await expect(member).toBeChecked();
  await member.click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(details).toContainText("No leader");
  await expect(details).toContainText("No members");
});
