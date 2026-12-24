import { expect, test } from "@playwright/test";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("numbers issues within the selected workspace", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Engineering workspace");
  const otherWorkspace = await createWorkspaceByApi(page, "Other workspace");
  await page.goto("/workspaces/" + workspace.slug);
  await page.getByRole("link", { name: "Issues", exact: true }).click();

  async function switchWorkspace(target: typeof workspace) {
    await page.getByRole("button", { name: /^Workspace and account:/ }).click();
    await page
      .getByRole("menuitemradio", { name: target.name, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/${target.slug}$`));
    const issues = page.getByRole("link", { name: "Issues", exact: true });
    await expect(issues).toHaveAttribute(
      "href",
      `/workspaces/${target.slug}/issues`,
    );
    await issues.click();
  }

  async function issueCreate(
    title: string,
    workspaceSelector: string,
    estimate?: number,
  ) {
    await page.getByRole("button", { name: "New issue", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    if (estimate != null) {
      await page.getByLabel("Estimate", { exact: true }).fill(String(estimate));
    }
    const [request] = await Promise.all([
      page.waitForRequest(
        (target) =>
          target.url().endsWith("/api/graphql") &&
          target.postDataJSON()?.operationName === "IssueCreate",
      ),
      page.getByRole("button", { name: "Save", exact: true }).click(),
    ]);
    expect(request.headers()["x-workspace"]).toBe(workspaceSelector);
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }

  await issueCreate("Engineering issue", workspace.slug, 5);
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  const engineeringIssue = page.getByRole("listitem").filter({
    has: page.getByRole("button", { name: "Edit #1" }),
  });
  await expect(
    engineeringIssue.getByText("5 pts", { exact: true }),
  ).toBeVisible();
  await issueCreate("Platform issue", workspace.slug);
  await expect(page.getByText("#2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit #1" }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    engineeringIssue.getByText("Done", { exact: true }),
  ).toBeVisible();

  await engineeringIssue
    .getByRole("link", { name: "Engineering issue", exact: true })
    .click();
  await expect(page.getByText("Estimate", { exact: true })).toBeVisible();
  await expect(page.getByText("5 pts", { exact: true })).toBeVisible();
  await expect(page.getByText("Started", { exact: true })).toBeVisible();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Issues", exact: true })
    .click();
  await expect(engineeringIssue).toBeVisible();
  await page.getByRole("button", { name: "Edit #1" }).click();
  await page.getByLabel("Estimate", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    engineeringIssue.getByText("5 pts", { exact: true }),
  ).toHaveCount(0);

  await switchWorkspace(otherWorkspace);
  await issueCreate("Other engineering issue", otherWorkspace.slug);
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Engineering issue", { exact: true }),
  ).toHaveCount(0);

  await switchWorkspace(workspace);
  await expect(
    engineeringIssue.getByText("Done", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Other engineering issue", { exact: true }),
  ).toHaveCount(0);
});

test("restores issues from the archive and trash", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue lifecycle");
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "New issue", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Keep this issue");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const issue = page
    .getByRole("listitem")
    .filter({ hasText: "Keep this issue" });
  const view = page.getByRole("combobox", { name: "Issue view", exact: true });
  async function selectView(name: "Active" | "Archived" | "Trash") {
    await view.click();
    await page.getByRole("option", { name, exact: true }).click();
  }

  await issue.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(issue).toHaveCount(0);
  await selectView("Archived");
  await issue.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(issue).toHaveCount(0);
  await selectView("Active");
  await issue
    .getByRole("button", { name: "Move to trash", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash", exact: true })
    .click();
  await expect(issue).toHaveCount(0);
  await selectView("Trash");
  await issue.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(issue).toHaveCount(0);
  await selectView("Active");
  await expect(issue).toContainText("#1");
});

test("searches, filters across dimensions, and sorts issues", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue search and filter");
  const headers = { "x-workspace": workspace.slug };
  const { selectedWorkspace } = await graphqlRequest<{
    selectedWorkspace: {
      issueStatuses: { edges: Array<{ node: { id: string; type: string } }> };
    };
  }>(
    page.request,
    "query { selectedWorkspace { issueStatuses(first: 20) { edges { node { id type } } } } }",
    {},
    headers,
  );
  const todoStatusId = selectedWorkspace.issueStatuses.edges.find(
    ({ node }) => node.type === "UNSTARTED",
  )!.node.id;
  const startedStatusId = selectedWorkspace.issueStatuses.edges.find(
    ({ node }) => node.type === "STARTED",
  )!.node.id;

  const { projectCreate } = await graphqlRequest<{
    projectCreate: { id: string };
  }>(
    page.request,
    "mutation ($input: ProjectCreateInput!) { projectCreate(input: $input) { id } }",
    { input: { name: "Core Platform" } },
    headers,
  );
  const { issueLabelCreate } = await graphqlRequest<{
    issueLabelCreate: { id: string };
  }>(
    page.request,
    "mutation ($input: IssueLabelCreateInput!) { issueLabelCreate(input: $input) { id } }",
    { input: { name: "Backend", color: "#2563eb" } },
    headers,
  );
  const { issueCreate: alpha } = await graphqlRequest<{
    issueCreate: { id: string };
  }>(
    page.request,
    "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
    {
      input: {
        title: "Alpha API task",
        description: "Configure PostgreSQL fulltext index",
        statusId: todoStatusId,
        priority: 3,
        estimate: 2,
        projectId: projectCreate.id,
      },
    },
    headers,
  );
  await graphqlRequest(
    page.request,
    "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
    {
      input: {
        title: "Beta urgent fix",
        description: "Repair webhook signature verifier",
        statusId: startedStatusId,
        priority: 0,
        estimate: 8,
      },
    },
    headers,
  );
  await graphqlRequest(
    page.request,
    "mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { id } }",
    { id: alpha.id, input: { labelIdsToAdd: [issueLabelCreate.id] } },
    headers,
  );

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await expect(page.getByText("2 issues", { exact: true })).toBeVisible();

  await page.getByLabel("Search issues", { exact: true }).fill("fulltext");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Alpha API task", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(page.getByText("2 issues", { exact: true })).toBeVisible();

  await page.getByLabel("Search issues", { exact: true }).fill("#2");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Beta urgent fix", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Filter by status", exact: true })
    .click();
  await page.getByRole("option", { name: "In progress", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Filter by priority", exact: true })
    .click();
  await page.getByRole("option", { name: "Urgent", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Filter by assignee", exact: true })
    .click();
  await page.getByRole("option", { name: "Unassigned", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Filter by project", exact: true })
    .click();
  await page.getByRole("option", { name: "No project", exact: true }).click();
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Beta urgent fix", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Filter by label", exact: true })
    .click();
  await page.getByRole("option", { name: "Backend", exact: true }).click();
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Alpha API task", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Sort issues", exact: true })
    .click();
  await page.getByRole("option", { name: "Priority", exact: true }).click();
  const rows = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: /^(Alpha API task|Beta urgent fix)$/ }),
  });
  await expect(rows).toHaveText([/Beta urgent fix/, /Alpha API task/]);
});

test("manages sub-issues and typed issue relations", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Hierarchy and relations");
  const headers = { "x-workspace": workspace.slug };

  await graphqlRequest(
    page.request,
    "mutation ($input: IssueStatusCreateInput!) { issueStatusCreate(input: $input) { id } }",
    { input: { type: "DUPLICATE", name: "Duplicate" } },
    headers,
  );
  const { selectedWorkspace } = await graphqlRequest<{
    selectedWorkspace: {
      issueStatuses: { edges: Array<{ node: { id: string; type: string } }> };
    };
  }>(
    page.request,
    "query { selectedWorkspace { issueStatuses(first: 20) { edges { node { id type } } } } }",
    {},
    headers,
  );
  const todoStatusId = selectedWorkspace.issueStatuses.edges.find(
    ({ node }) => node.type === "UNSTARTED",
  )!.node.id;

  const { issueCreate: parentIssue } = await graphqlRequest<{
    issueCreate: { id: string };
  }>(
    page.request,
    "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
    { input: { title: "Parent epic", statusId: todoStatusId, priority: 1 } },
    headers,
  );
  const { issueCreate: dupCandidate } = await graphqlRequest<{
    issueCreate: { id: string };
  }>(
    page.request,
    "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
    {
      input: {
        title: "Duplicate candidate",
        statusId: todoStatusId,
        priority: 2,
      },
    },
    headers,
  );
  await graphqlRequest(
    page.request,
    "mutation ($input: CustomFieldDefinitionCreateInput!) { customFieldDefinitionCreate(input: $input) { id } }",
    {
      input: {
        ownerType: "ISSUE",
        key: "ticket_code",
        name: "Ticket code",
        type: "TEXT",
        validations: { required: true },
      },
    },
    headers,
  );

  await page.goto(`/workspaces/${workspace.slug}/issues/${parentIssue.id}`);
  await page
    .getByRole("button", { name: "Add sub-issue", exact: true })
    .click();
  await page.getByLabel("Sub-issue title", { exact: true }).fill("Child task");
  await page.getByLabel("Ticket code").fill("SUB-1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("0/1 sub-issues", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Child task" })).toBeVisible();

  await page
    .getByRole("button", { name: "Add sub-issue", exact: true })
    .click();
  await page
    .getByLabel("Sub-issue title", { exact: true })
    .fill("Second child task");
  await page.getByLabel("Ticket code").fill("SUB-2");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("0/2 sub-issues", { exact: true })).toBeVisible();

  const subIssueRows = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: /^(Child task|Second child task)$/ }),
  });
  await expect(subIssueRows).toHaveText([/Child task/, /Second child task/]);
  await page.getByRole("button", { name: "Move #4 up", exact: true }).click();
  await expect(subIssueRows).toHaveText([/Second child task/, /Child task/]);

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  const childRow = page.getByRole("listitem").filter({
    has: page.getByRole("button", { name: "Edit #3" }),
  });
  await expect(childRow.getByText("Parent #1", { exact: true })).toBeVisible();

  await graphqlRequest(
    page.request,
    "mutation ($id: ID!) { issueDelete(id: $id) }",
    { id: parentIssue.id },
    headers,
  );
  await page.reload();

  await page.getByRole("button", { name: "Edit #3" }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit #3" })).toBeVisible();

  await graphqlRequest(
    page.request,
    "mutation ($id: ID!) { issueUnarchive(id: $id) { id } }",
    { id: parentIssue.id },
    headers,
  );
  await page.reload();
  await expect(childRow.getByText("Parent #1", { exact: true })).toBeVisible();

  await page.goto(`/workspaces/${workspace.slug}/issues/${dupCandidate.id}`);
  await page.getByRole("button", { name: "Add relation", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Relation type", exact: true })
    .click();
  await page.getByRole("option", { name: "Blocked by", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Target issue", exact: true })
    .click();
  await page
    .getByRole("option", { name: "#1 · Parent epic", exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Blocked by ·/)).toBeVisible();

  await page
    .getByRole("button", { name: "Edit relation", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Relation type", exact: true })
    .click();
  await page.getByRole("option", { name: "Duplicate of", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.getByText("Duplicate", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "#1 · Parent epic" }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "#1 · Parent epic" }).first().click();
  await expect(page).toHaveURL(
    new RegExp(`/workspaces/${workspace.slug}/issues/${parentIssue.id}$`),
  );
  await expect(page.getByText("1/2 sub-issues", { exact: true })).toBeVisible();
  await expect(page.getByText(/Duplicated by · Duplicate/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "#2 · Duplicate candidate" }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Remove relation", exact: true })
    .click();
  await expect(
    page.getByText("No relations yet.", { exact: true }),
  ).toBeVisible();
});
