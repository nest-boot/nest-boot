import { expect, test } from "@playwright/test";
import { issueAction } from "./utils/issue-table.js";
import { addListFilter } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test.use({ timezoneId: "America/Los_Angeles" });

test("customizes issue statuses, assigns a dated issue, and filters by content and label", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue status workspace");
  const base = `/workspaces/${workspace.slug}`;
  await graphqlRequest(
    page.request,
    'mutation ($id: ID!) { workspaceUpdate(id: $id, input: { timezone: "Asia/Singapore" }) { id } }',
    { id: workspace.id },
    { "x-workspace": workspace.slug },
  );
  const { currentWorkspaceMember } = await graphqlRequest<{
    currentWorkspaceMember: { id: string; name: string };
  }>(
    page.request,
    "query { currentWorkspaceMember { id name } }",
    {},
    { "x-workspace": workspace.slug },
  );

  await page.goto(`${base}/workflow`);
  await expect(page).toHaveURL(`${base}/settings/issue-statuses`);
  await expect(
    page.getByRole("region", { name: "Backlog", exact: true }),
  ).toContainText("Default");
  const add = page.getByRole("button", { name: "Add status to Unstarted" });
  await add.click();
  await expect(
    page.getByRole("dialog", { name: "Add status to Unstarted" }),
  ).toBeVisible();
  await expect(page.getByLabel("Status name")).toBeFocused();
  await page.getByLabel("Status name").fill("Discard");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Status name")).toHaveCount(0);
  await expect(add).toBeFocused();
  await add.click();
  await page.getByLabel("Status name").fill("Needs review");
  const color = page.getByRole("button", { name: "Color", exact: true });
  await color.click();
  await page.getByRole("button", { name: "#2563eb" }).click();
  await page.getByLabel("Status description").fill("Awaiting a reviewer.");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const original = page
    .getByRole("listitem")
    .filter({ hasText: "Needs review" });
  await original
    .getByRole("button", { name: "Actions for Needs review" })
    .click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Edit status" });
  await expect(edit.getByLabel("Status name")).toHaveValue("Needs review");
  await color.click();
  await expect(page.getByLabel("Custom color", { exact: true })).toHaveValue(
    "#2563eb",
  );
  await page.keyboard.press("Escape");
  await expect(edit).toBeVisible();
  await expect(page.getByLabel("Status description")).toHaveValue(
    "Awaiting a reviewer.",
  );
  await page.getByLabel("Status name").fill("Ready for review");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const ready = page
    .getByRole("listitem")
    .filter({ hasText: "Ready for review" });
  const todo = page.getByRole("region", { name: "Unstarted", exact: true });
  const target = todo.getByRole("listitem").filter({ hasText: /^Todo/ });
  await ready.getByTitle("Drag to reorder").dragTo(target, {
    targetPosition: { x: 20, y: 3 },
  });
  await expect(todo.getByRole("listitem").first()).toContainText(
    "Ready for review",
  );
  await expect(ready.getByText("Awaiting a reviewer.")).toBeVisible();
  await expect(
    ready.locator("svg[data-status=UNSTARTED] circle"),
  ).toHaveAttribute("stroke", "#2563eb");
  const actions = page.getByRole("button", {
    name: "Actions for Ready for review",
  });
  await actions.click();
  await page.getByRole("menuitem", { name: "Archive", exact: true }).click();
  const archived = page.getByRole("region", { name: "Archived statuses" });
  await expect(archived).toContainText("Ready for review");
  await expect(todo).not.toContainText("Ready for review");
  await actions.click();
  await page.getByRole("menuitem", { name: "Restore", exact: true }).click();
  await expect(archived).toHaveCount(0);
  await expect(todo.getByRole("listitem").first()).toContainText(
    "Ready for review",
  );

  await expect(
    page
      .getByRole("region", { name: "Duplicate", exact: true })
      .getByRole("listitem"),
  ).toContainText("Duplicate");
  await expect(
    page.getByRole("button", { name: "Add status to Duplicate" }),
  ).toHaveCount(0);
  await graphqlRequest(
    page.request,
    "mutation { workspaceSettingsUpdate(input:{triageEnabled:true}){settings{triageEnabled}} }",
    {},
    { "x-workspace": workspace.slug },
  );
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Triage", exact: true }),
  ).not.toContainText("Default");
  await expect(
    page.getByRole("region", { name: "Backlog", exact: true }),
  ).toContainText("Default");
  await page.getByRole("button", { name: "Actions for Triage" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Make default" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await actions.click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "Make default",
    "Edit",
    "Archive",
  ]);
  await page.getByRole("menuitem", { name: "Make default" }).click();
  await expect(ready).toContainText("Default");
  await page.reload();
  await expect(ready).toContainText("Default");
  await actions.click();
  await expect(page.getByRole("menuitem")).toHaveText(["Edit"]);
  await page.keyboard.press("Escape");
  const nameButton = ready.getByRole("button", {
    name: "Ready for review",
    exact: true,
  });
  await nameButton.press("Alt+ArrowDown");
  await expect(todo.getByRole("listitem").last()).toContainText(
    "Ready for review",
  );
  await expect(nameButton).toBeFocused();
  await expect(ready).toContainText("Default");
  await page.clock.setFixedTime(new Date("2027-03-14T16:30:00Z"));
  await page.goto(`${base}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Review release notes");
  const initial = page.getByRole("combobox", { name: "Status", exact: true });
  await expect(initial).toContainText("Ready for review");
  await expect(
    initial.locator("svg[data-status=UNSTARTED] circle"),
  ).toHaveAttribute("stroke", "#2563eb");
  const due = page.getByRole("button", { name: "Due date", exact: true });
  await due.click();
  const deadline = page
    .getByLabel("Due date", { exact: true })
    .and(page.locator("input"));
  await page.getByRole("button", { name: "Set Due date to today" }).click();
  await expect(deadline).toHaveValue("2027-03-15");
  await deadline.fill("2027-03-14");
  await page.keyboard.press("Escape");
  await page.getByRole("combobox", { name: "Assignee", exact: true }).click();
  await page
    .getByRole("option", { name: currentWorkspaceMember.name, exact: true })
    .click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const issue = page
    .getByRole("row")
    .filter({ hasText: "Review release notes" });
  await expect(issue).toContainText("Ready for review");
  await expect(
    issue.locator("svg[data-status=UNSTARTED] circle"),
  ).toHaveAttribute("stroke", "#2563eb");
  await expect(issue).toContainText(currentWorkspaceMember.name);
  await expect(issue.locator("time")).toHaveAttribute("datetime", "2027-03-14");
  await expect(issue.getByText("Overdue", { exact: true })).toBeVisible();
  await issueAction(page, 1, "Edit");
  await expect(due.locator("time")).toHaveAttribute("datetime", "2027-03-14");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const { issues } = await graphqlRequest<{
    issues: { edges: Array<{ node: { id: string } }> };
  }>(
    page.request,
    "query { issues(first: 1) { edges { node { id } } } }",
    {},
    { "x-workspace": workspace.slug },
  );
  const { issueLabelCreate } = await graphqlRequest<{
    issueLabelCreate: { id: string };
  }>(
    page.request,
    'mutation { issueLabelCreate(input: { name: "Release", color: "#2563eb" }) { id } }',
    {},
    { "x-workspace": workspace.slug },
  );
  await graphqlRequest(
    page.request,
    "mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { id } }",
    {
      id: issues.edges[0].node.id,
      input: { labelIdsToAdd: [issueLabelCreate.id] },
    },
    { "x-workspace": workspace.slug },
  );
  await page.reload();

  await addListFilter(page, "Label", "Release");
  await expect(
    page.getByRole("button", { name: "Label contains Release" }),
  ).toBeVisible();
  await expect(issue).toBeVisible();
  await page.getByLabel("Search issues").fill("no match");
  await page.getByLabel("Search issues").press("Enter");
  // The row also disappears temporarily while the search is loading.
  await expect(page.getByText("0 issues", { exact: true })).toBeVisible();
  await expect(issue).toHaveCount(0);
  await page.getByLabel("Search issues").fill("release notes");
  await page.getByLabel("Search issues").press("Enter");
  await expect(issue).toBeVisible();
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();

  // Duplicate is filterable but requires an original issue when applied.
  await addListFilter(page, "Status", "Duplicate");
  await expect(page.getByText("0 issues", { exact: true })).toBeVisible();

  await page.goto(base + "/settings/issue-statuses");
  await ready.getByRole("link", { name: "1 issue", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Status contains Ready for review" }),
  ).toBeVisible();
  await expect(issue).toBeVisible();
  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(`${base}/settings/issue-statuses`);
  await expect(
    page.getByRole("heading", { name: "任务状态", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "在「未开始」中添加状态", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Ready for review", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "重复", exact: true }),
  ).toBeVisible();
  await page.goto(`${base}/issues`);
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await page.getByRole("combobox", { name: "状态", exact: true }).click();
  await expect(
    page.getByRole("option", { name: "待处理", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Ready for review", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "分诊", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "重复", exact: true }),
  ).toHaveCount(0);
});
