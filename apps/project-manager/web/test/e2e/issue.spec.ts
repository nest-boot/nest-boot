import { expect, test } from "@playwright/test";
import { issueAction, issueRow } from "./utils/issue-table.js";
import {
  addListFilter,
  clearListFilters,
  sortList,
} from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("numbers issues within the selected workspace", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Engineering workspace");
  const otherWorkspace = await createWorkspaceByApi(page, "Other workspace");
  await page.goto(`/workspaces/${workspace.slug}/settings/estimates`);
  await page.getByRole("combobox", { name: "Estimation scale" }).click();
  await page.getByRole("option", { name: /Fibonacci/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Estimate settings saved")).toBeVisible();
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
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    if (estimate != null) {
      await page
        .getByRole("combobox", { name: "Estimate", exact: true })
        .click();
      await page
        .getByRole("option", { name: `${estimate} pts`, exact: true })
        .click();
    }
    const [request] = await Promise.all([
      page.waitForRequest(
        (target) =>
          target.url().endsWith("/api/graphql") &&
          target.postDataJSON()?.operationName === "IssueCreate",
      ),
      page.getByRole("button", { name: "Create", exact: true }).click(),
    ]);
    expect(request.headers()["x-workspace"]).toBe(workspaceSelector);
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }

  await issueCreate("Engineering issue", workspace.slug, 5);
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  const engineeringIssue = issueRow(page, 1);
  await expect(
    engineeringIssue.getByText("5 pts", { exact: true }),
  ).toBeVisible();
  await expect(
    engineeringIssue.getByText("Backlog", { exact: true }),
  ).toBeVisible();
  await issueCreate("Platform issue", workspace.slug);
  await expect(page.getByText("#2", { exact: true })).toBeVisible();
  await issueAction(page, 1, "Edit");
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    engineeringIssue.getByText("Done", { exact: true }),
  ).toBeVisible();

  await engineeringIssue
    .getByRole("link", { name: "Engineering issue", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Estimate", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("5 pts", { exact: true })).toBeVisible();
  await expect(page.getByText("Started", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Issues", exact: true })
    .click();
  await expect(engineeringIssue).toBeVisible();
  await issueAction(page, 1, "Edit");
  await page.getByRole("combobox", { name: "Estimate", exact: true }).click();
  await page.getByRole("option", { name: "No estimate" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    engineeringIssue.getByText("No estimate", { exact: true }),
  ).toBeVisible();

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
  await engineeringIssue
    .getByRole("link", { name: "Engineering issue", exact: true })
    .click();
  await expect(page.getByRole("combobox", { name: "Estimate" })).toHaveText(
    "Estimate",
  );
});

test("restores issues from the archive and trash", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue lifecycle");
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Keep this issue");
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const issue = page.getByRole("row").filter({ hasText: "Keep this issue" });
  const view = page.getByRole("button", { name: /^View: / });
  async function selectView(name: "Active" | "Archived" | "Trash") {
    await view.click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  }

  await issueAction(page, 1, "Archive");
  await expect(issue).toHaveCount(0);
  await selectView("Archived");
  await issueAction(page, 1, "Restore");
  await expect(issue).toHaveCount(0);
  await selectView("Active");
  await issueAction(page, 1, "Move to trash");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash", exact: true })
    .click();
  await expect(issue).toHaveCount(0);
  await selectView("Trash");
  await issueAction(page, 1, "Restore");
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
  const alphaRow = issueRow(page, 1);
  await expect(alphaRow.getByText("Core Platform")).toBeVisible();
  await expect(alphaRow.getByRole("link")).toHaveText("Alpha API task");

  await page.getByLabel("Search issues", { exact: true }).fill("fulltext");
  await page.getByLabel("Search issues").press("Enter");
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Alpha API task", exact: true }),
  ).toBeVisible();

  await clearListFilters(page);
  await expect(page.getByText("2 issues", { exact: true })).toBeVisible();

  await page.getByLabel("Search issues", { exact: true }).fill("#2");
  await page.getByLabel("Search issues").press("Enter");
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Beta urgent fix", exact: true }),
  ).toBeVisible();

  await clearListFilters(page);
  await addListFilter(page, "Priority", "Urgent");
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Priority contains Urgent/ }).click();
  await page.getByRole("option", { name: "Low", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("2 issues", { exact: true })).toBeVisible();
  await clearListFilters(page);
  await addListFilter(page, "Status", "In progress");
  await addListFilter(page, "Priority", "Urgent");
  await addListFilter(page, "Assignee", null);
  await addListFilter(page, "Project", null);
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Beta urgent fix", exact: true }),
  ).toBeVisible();

  await clearListFilters(page);
  await addListFilter(page, "Label", "Backend");
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Alpha API task", exact: true }),
  ).toBeVisible();

  await clearListFilters(page);
  await sortList(page, "Priority");
  const rows = page.getByRole("row").filter({
    has: page.getByRole("link", { name: /^(Alpha API task|Beta urgent fix)$/ }),
  });
  await expect(rows).toHaveText([/Beta urgent fix/, /Alpha API task/]);
});

test("manages sub-issues and typed issue relations", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Hierarchy and relations");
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

  const { issueCreate: parentIssue } = await graphqlRequest<{
    issueCreate: { id: string };
  }>(
    page.request,
    "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
    { input: { title: "Parent epic", statusId: todoStatusId, priority: 1 } },
    headers,
  );
  const { cyclesEnable } = await graphqlRequest<{
    cyclesEnable: { id: string };
  }>(
    page.request,
    "mutation($input:CyclesEnableInput!){cyclesEnable(input:$input){id}}",
    {
      input: {
        durationWeeks: 1,
        startDate: new Date().toISOString().slice(0, 10),
      },
    },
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
        cycleId: cyclesEnable.id,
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
  const subIssues = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("heading", { name: "Sub-issues", exact: true }),
  });
  const createSubIssue = subIssues.getByRole("button", {
    name: "Create sub-issue",
    exact: true,
  });
  await expect(createSubIssue).toBeVisible();
  await expect(subIssues.locator('[data-slot="card-content"]')).toBeHidden();
  await createSubIssue.click();
  const creator = page.getByRole("dialog", { name: "Create sub-issue" });
  await expect(creator).toBeVisible();
  await expect(creator.getByText("Parent #1")).toBeVisible();
  await expect(creator.getByLabel("Parent issue")).toHaveCount(0);
  await creator
    .getByRole("textbox", { name: "Description", exact: true })
    .pressSequentially("Child **details**");
  const chip = creator.getByRole("button", { name: "Due date", exact: true });
  await chip.click();
  await page.locator("input[type=date]").fill("2027-02-01");
  await page.keyboard.press("Escape");
  await expect(chip.locator("time")).toHaveAttribute("datetime", "2027-02-01");
  await creator
    .getByLabel("Sub-issue title", { exact: true })
    .fill("Child task");
  await creator.getByLabel("Ticket code").fill("SUB-1");
  const createRequest = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/graphql") &&
      request.postDataJSON()?.operationName === "IssueCreate",
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(creator).toBeHidden();
  expect((await createRequest).postDataJSON().variables.input).toMatchObject({
    parentId: parentIssue.id,
    description: "Child **details**",
    dueDate: "2027-02-01",
  });
  await expect(page.getByRole("link", { name: "Child task" })).toBeVisible();

  await createSubIssue.click();
  await page
    .getByLabel("Sub-issue title", { exact: true })
    .fill("Second child task");
  await expect(creator.locator("input[name=description]")).toHaveValue("");
  await expect(chip).toHaveText("Due date");
  await page.getByLabel("Ticket code").fill("SUB-2");
  await page.getByRole("button", { name: "Create", exact: true }).click();

  const subIssueRows = subIssues.getByRole("row").filter({
    has: page.getByRole("link", { name: /^(Child task|Second child task)$/ }),
  });
  await expect(subIssueRows).toHaveText([/Child task/, /Second child task/]);
  await expect(subIssues.locator('[data-slot="card-description"]')).toHaveCount(
    0,
  );
  await issueAction(page, 4, "Move #4 up");
  await expect(subIssueRows).toHaveText([/Second child task/, /Child task/]);

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  const childRow = issueRow(page, 3);
  await expect(childRow.getByRole("link")).toHaveText("Child task");
  await expect(childRow).not.toContainText("Parent #1");

  await graphqlRequest(
    page.request,
    "mutation ($id: ID!) { issueDelete(id: $id) }",
    { id: parentIssue.id },
    headers,
  );
  await page.reload();

  await expect(issueRow(page, 2)).toBeVisible();
  await expect(childRow).toHaveCount(0);
  await expect(issueRow(page, 4)).toHaveCount(0);

  await graphqlRequest(
    page.request,
    "mutation ($id: ID!) { issueUnarchive(id: $id) { id } }",
    { id: parentIssue.id },
    headers,
  );
  await page.reload();
  await expect(
    childRow.getByRole("link", { name: "Child task" }),
  ).toBeVisible();

  await issueAction(page, 3, "Edit");
  await expect(
    page.getByRole("combobox", { name: "Parent issue", exact: true }),
  ).toContainText("Parent epic");
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(childRow.getByText("Done", { exact: true })).toBeVisible();

  await page.goto(`/workspaces/${workspace.slug}/issues/${dupCandidate.id}`);
  await page.getByRole("button", { name: "Add relation", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Add relation" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Relation type", exact: true })
    .click();
  await page.getByRole("option", { name: "Blocked by", exact: true }).click();
  await page.getByRole("checkbox", { name: "#1 · Parent epic" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Done", exact: true })
    .click();
  await expect(page.getByText(/Blocked by ·/)).toBeVisible();

  await page
    .getByRole("button", { name: "Edit relation", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Edit relation" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Relation type", exact: true })
    .click();
  await page.getByRole("option", { name: "Duplicate of", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.getByText("Duplicate", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "#1 · Parent epic" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/workspaces/${workspace.slug}/issues/${parentIssue.id}$`),
  );
  await expect(subIssueRows).toHaveCount(2);
  await expect(subIssues.getByText("Done", { exact: true })).toBeVisible();
  await expect(page.getByText(/Duplicated by · Duplicate/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "#2 · Duplicate candidate" }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Remove relation", exact: true })
    .click();
  const relations = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("button", { name: "Add relation", exact: true }),
  });
  await expect(relations).toBeVisible();
  await expect(relations.locator('[data-slot="card-content"]')).toBeHidden();
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await issueAction(page, 2, "Edit");
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }),
  ).toContainText("Backlog");
  await expect(
    page.getByRole("combobox", { name: "Cycle", exact: true }),
  ).toContainText("Cycle 1");
});

test("quick edit keeps an assignee avatar outside the first member page", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Assignee avatar");
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Review avatars");
  const assignee = page.getByRole("combobox", {
    name: "Assignee",
    exact: true,
  });
  await assignee.click();
  const name = "E2E Administrator";
  await page.getByRole("option", { name, exact: true }).click();
  await expect(assignee.locator('[data-slot="avatar"]')).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(issueRow(page, 1)).toContainText(name);
  await page.route("**/api/graphql", async (route) => {
    const { operationName } = route.request().postDataJSON();
    if (
      !["ActiveWorkspaceMembers", "WorkspaceMemberAvatar"].includes(
        operationName,
      )
    )
      return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    if (operationName === "ActiveWorkspaceMembers") {
      json.data.selectedWorkspace.members.edges = [];
    } else {
      json.data.workspaceMember.user.image = "/logo.svg";
    }
    await route.fulfill({ response, json });
  });
  await issueAction(page, 1, "Edit");
  await expect(assignee.locator("img")).toHaveAttribute("src", "/logo.svg");
  await expect(assignee).toHaveText(name);
});
