import { expect, test } from "@playwright/test";
import { issueAction } from "./utils/issue-table.js";
import {
  addListFilter,
  clearListFilters,
  sortList,
} from "./utils/data-filter.js";

import { signInAsE2eAdministrator, testPassword } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { uniqueSeed } from "./utils/unique.js";
import {
  addWorkspaceMemberByApi,
  createWorkspaceByApi,
} from "./utils/workspace.js";
import type { Page } from "@playwright/test";

async function projectAction(page: Page, name: string, action: string) {
  await page
    .getByRole("row")
    .filter({
      has: page.getByRole("link", { name, exact: true }),
    })
    .getByRole("button", { name: "Open row actions" })
    .click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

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
  await page.getByLabel("Name", { exact: true }).fill("Calendar release");
  const start = page.getByRole("button", { name: "Start date", exact: true });
  const target = page.getByRole("button", { name: "Target date", exact: true });
  async function setTarget(value: string) {
    await target.click();
    await page.locator('input[type="date"][name="targetDate"]').fill(value);
    await page.keyboard.press("Escape");
  }
  await start.click();
  await page.getByRole("button", { name: "Set Start date to today" }).click();
  await page.keyboard.press("Escape");
  await expect(start.locator("time")).toHaveAttribute("datetime", "2027-03-15");
  await setTarget("2027-03-14");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByText("The start date must be on or before the target date."),
  ).toBeVisible();
  await setTarget("2027-03-15");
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
  await expect(target.locator("time")).toHaveAttribute(
    "datetime",
    "2027-03-15",
  );
  await setTarget("");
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
  await page.getByLabel("Name", { exact: true }).fill("Product launch");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Product launch", exact: true }),
  ).toBeVisible();
  const issueCard = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("heading", { name: "Issues", exact: true }),
  });
  await expect(issueCard).toBeVisible();
  await expect(issueCard.locator('[data-slot="card-content"]')).toHaveCount(0);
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
  await expect(
    issues.getByRole("columnheader", { name: "Status" }),
  ).toBeVisible();
  await expect(
    issues.getByRole("columnheader", { name: "Assignee" }),
  ).toBeVisible();
  const search = issueCard.getByRole("combobox", { name: "Search issues" });
  const read = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/graphql") &&
      req.postDataJSON()?.operationName === "ProjectIssues" &&
      req.postDataJSON().variables.query === "Implement",
  );
  await search.fill("Implement");
  await search.press("Enter");
  expect((await read).postDataJSON().variables.id).toBe(
    projectUrl.split("/").at(-1),
  );
  await expect(issues.getByText("Design launch")).toHaveCount(0);
  await expect(issues.getByText("Implement launch")).toBeVisible();
  await search.fill("unrelated");
  await search.press("Enter");
  await expect(issueCard.getByText("No matching results")).toBeVisible();
  await search.clear();
  await search.press("Enter");
  await expect(issues.getByText("Design launch")).toBeVisible();
  await expect(page).toHaveURL(projectUrl);
  await expect(
    issueCard.getByRole("button", { name: "Open row actions" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Issues", exact: true }).click();
  await issueAction(page, 2, "Edit");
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
  await projectAction(page, "Product launch", "Archive");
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
  await page.getByLabel("Name", { exact: true }).fill("Recoverable project");
  await page.getByRole("combobox", { name: "Priority", exact: true }).click();
  await page.getByRole("option", { name: "Urgent", exact: true }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Recoverable project" }),
  ).toBeVisible();
  await expect(page.getByText("Urgent", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Edited project");
  await page.getByRole("combobox", { name: "Priority", exact: true }).click();
  await page.getByRole("option", { name: "No priority", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Edited project", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No priority", { exact: true })).toBeVisible();
  await page.goto(projectsUrl);
  const project = page.getByRole("row").filter({ hasText: "Edited project" });
  await projectAction(page, "Edited project", "Archive");
  await expect(project).toHaveCount(0);
  async function selectView(name: string) {
    await page.getByRole("button", { name: /^View: / }).click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  }
  await selectView("Archived");
  await projectAction(page, "Edited project", "Restore");
  await expect(project).toHaveCount(0);
  await selectView("Active");
  await expect(project).toBeVisible();
  await projectAction(page, "Edited project", "Move to trash");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash" })
    .click();
  await expect(project).toHaveCount(0);
  await selectView("Trash");
  await projectAction(page, "Edited project", "Restore");
  await expect(project).toHaveCount(0);
  await selectView("Active");
  await expect(project).toContainText("Edited project");
});

test("only offers permitted project row actions", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project permissions");
  await graphqlRequest(
    page.request,
    'mutation { projectCreate(input: { name: "Restricted project" }) { id } }',
    {},
    { "x-workspace": workspace.slug },
  );
  const path = `/workspaces/${workspace.slug}/projects`;
  const denied = ["delete"];
  await page.route("**/api/graphql", async (route) => {
    if (
      route.request().postDataJSON().operationName !==
      "getCurrentWorkspaceFromWorkspaceLayout"
    )
      return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.data.currentAbilityRules.push({
      actions: denied,
      subjects: ["Project"],
      fields: null,
      conditions: null,
      reason: null,
      inverted: true,
    });
    return route.fulfill({ response, json });
  });
  await page.goto(path);
  const row = page.getByRole("row").filter({ hasText: "Restricted project" });
  const more = row.getByRole("button", { name: "Open row actions" });
  await more.click();
  await expect(page.getByRole("menuitem")).toHaveText(["Archive"]);
  denied.push("update");
  await page.reload();
  await expect(row).toBeVisible();
  await expect(more).toHaveCount(0);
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
  const rows = page.getByRole("row").filter({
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
  await page
    .getByRole("button", { name: "Add status to Planned", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Add status to Planned" })
    .getByRole("textbox", { name: "Status name" })
    .fill("Ready for review");
  await page
    .getByRole("checkbox", {
      name: "Projects can stay in this status indefinitely",
    })
    .check();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const ready = page.getByRole("button", {
    name: "Ready for review",
    exact: true,
  });
  await ready.hover();
  const row = page.getByRole("listitem").filter({ has: ready });
  await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(ready).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await ready.click();
  const edit = page.getByRole("dialog", { name: "Edit status" });
  await expect(edit.getByLabel("Status name")).toHaveValue("Ready for review");
  await expect(edit.getByRole("checkbox")).toBeChecked();
  await edit.getByRole("button", { name: "Cancel" }).click();
  await expect(ready).toBeFocused();

  const menu = page.getByRole("button", {
    name: "Actions for Ready for review",
  });
  await menu.click();
  await page.getByRole("menuitem", { name: "Archive", exact: true }).click();
  const archived = page.getByRole("region", { name: "Archived statuses" });
  await expect(archived).toContainText("Ready for review");
  await menu.click();
  await page.getByRole("menuitem", { name: "Restore", exact: true }).click();
  await expect(archived).toHaveCount(0);

  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Projects", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toHaveText("Backlog");
  await expect(status.locator("svg[data-status=BACKLOG] path")).toBeVisible();
  await status.click();
  await expect(
    page.getByRole("option", { name: "Backlog", exact: true }),
  ).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.getByLabel("Name", { exact: true }).fill("Status project");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Status project", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Properties" })
      .getByText("Backlog", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await status.click();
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
  await clearListFilters(page);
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
  await page.getByRole("button", { name: "Create label", exact: true }).click();
  await page.getByLabel("Label name", { exact: true }).fill("Platform team");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("Platform team", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Projects", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Platform release");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Labels", exact: true }),
  ).toBeVisible();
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
  await clearListFilters(page);
  await addListFilter(page, "Label", "Platform team");
  await expect(
    page.getByRole("link", { name: "Platform release", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await settings.click();
  await page.getByRole("button", { name: "Actions for Platform team" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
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
  await page.getByLabel("Name", { exact: true }).fill("Member launch");
  const leader = page
    .getByRole("dialog")
    .getByRole("region", { name: "Properties" })
    .getByRole("combobox", { name: "Leader", exact: true });
  await expect(leader).toHaveAttribute("data-slot", "property-chip");
  const avatar = leader.locator('[data-slot="avatar"]');
  await expect(avatar).toHaveCount(0);
  const member = page.getByRole("checkbox", { name: "E2E Administrator" });
  const members = page.getByRole("button", { name: "Members", exact: true });
  await expect(members).toHaveText("Members");
  await expect(member).toHaveCount(0);
  await leader.click();
  await page.getByRole("option", { name: "E2E Administrator" }).click();
  await expect(avatar).toBeVisible();
  await expect(members).toHaveAccessibleDescription("1 member");
  await members.click();
  await expect(member).toBeChecked();
  await expect(member).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const details = page.getByRole("region", { name: "Properties" });
  await expect(
    details.getByText("E2E Administrator", { exact: true }),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await expect(avatar).toBeVisible();
  await leader.click();
  await page.getByRole("option", { name: "No leader" }).click();
  await expect(avatar).toHaveCount(0);
  await members.click();
  await expect(member).toBeChecked();
  await expect(member).toBeEnabled();
  await member.click();
  await expect(member).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(members).toHaveText("Members");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(details).toContainText("No leader");
  await expect(details).toContainText("No members");
});

test("a leader found by search remains a member after reassignment", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project leader search");
  const email = uniqueSeed("project-leader") + "@example.com";
  const name = "Morgan Lee";
  await graphqlRequest(
    page.request,
    "mutation($input: UserCreateInput!) { userCreate(input: $input) { id } }",
    { input: { name, email, password: testPassword } },
  );
  const id = await addWorkspaceMemberByApi(page, workspace.id, email);
  // Keep Morgan outside the initial results without creating 30 extra accounts.
  await page.route("**/api/graphql", async (route) => {
    const request = route.request().postDataJSON();
    const { operationName, variables } = request;
    if (operationName !== "ActiveWorkspaceMembers") return route.continue();
    const response = await route.fetch({
      postData: { ...request, variables: { ...variables, after: null } },
    });
    const json = await response.json();
    const members = json.data.selectedWorkspace.members;
    if (variables.query) {
      for (const { node } of members.edges) {
        if (node.id === id && node.user) node.user.image = "/logo.svg";
      }
      return route.fulfill({ response, json });
    }
    const secondPage = variables.after === "next";
    members.edges = members.edges.filter(
      ({ node }: { node: { id: string } }) => (node.id === id) === secondPage,
    );
    members.pageInfo.hasNextPage = !secondPage;
    members.pageInfo.endCursor = secondPage ? null : "next";
    await route.fulfill({ response, json });
  });
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Name", { exact: true }).fill("Search and replace");
  const leader = dialog.getByRole("combobox", {
    name: "Leader",
    exact: true,
  });
  const members = dialog.getByRole("button", { name: "Members", exact: true });
  const member = page.getByRole("checkbox", { name });
  const admin = "E2E Administrator";
  await members.click();
  const administrator = page.getByRole("checkbox", { name: admin });
  await expect(administrator).toBeVisible();
  await expect(member).toHaveCount(0);
  await administrator.click();
  await page.getByRole("button", { name: "Load more", exact: true }).click();
  await member.click();
  await expect(administrator).toBeChecked();
  await expect(member).toBeChecked();
  await administrator.click();
  await member.click();
  await page.keyboard.press("Escape");
  await leader.click();
  await page.getByRole("combobox", { name: "Search Leader" }).fill("Morgan");
  const option = page.getByRole("option", { name, exact: true });
  await expect(option.locator("img")).toBeVisible();
  await option.click();
  await expect(leader).toHaveText(name);
  await expect(leader.locator("img")).toHaveAttribute("src", "/logo.svg");
  await members.click();
  await expect(member).toBeChecked();
  await expect(member).toBeDisabled();
  await page.keyboard.press("Escape");
  await leader.click();
  await page.getByRole("option", { name: admin }).click();
  await expect(members).toHaveAccessibleDescription("2 members");
  await members.click();
  await expect(administrator).toBeDisabled();
  await expect(member).toBeChecked();
  await expect(member).toBeEnabled();
  await member.click();
  await expect(member).not.toBeChecked();
  await page.getByPlaceholder("Search Members").fill("Morgan");
  await expect(administrator).toHaveCount(0);
  await member.click();
  await expect(member).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(members).toHaveAccessibleDescription("2 members");
  await members.click();
  await expect(page.getByPlaceholder("Search Members")).toHaveValue("");
  await expect(administrator).toBeChecked();
  await expect(member).toBeChecked();
  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog).toBeHidden();
  const details = page.getByRole("region", { name: "Properties" });
  await expect(details).toContainText(name);
  await expect(details.getByText(admin, { exact: true })).toBeVisible();
});
