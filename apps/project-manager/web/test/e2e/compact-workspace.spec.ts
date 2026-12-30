import { expect, test } from "@playwright/test";
import { openDatedCycleSetup, saveCycleSetup } from "./utils/cycle-settings.js";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import type { Page } from "@playwright/test";

async function setup(page: Page) {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Compact workspace");
  const headers = { "x-workspace": workspace.slug };
  await page.setViewportSize({ width: 390, height: 844 });
  return { base: `/workspaces/${workspace.slug}`, headers };
}

test("selecting from a full cycle schedule keeps the report in view", async ({
  page,
}) => {
  const { base, headers } = await setup(page);
  await graphqlRequest(
    page.request,
    "mutation {workspaceSettingsUpdate(input:{upcomingCycleCount:15}){settings{upcomingCycleCount}}}",
    {},
    headers,
  );
  await page.goto(base + "/cycles");
  await openDatedCycleSetup(page);
  await saveCycleSetup(page);
  const picker = page.getByRole("combobox", { name: "Cycle", exact: true });
  await expect(picker).toBeInViewport();
  await picker.click();
  await page.getByRole("option", { name: /Cycle 2\b/ }).click();
  await expect(
    page.getByRole("heading", { name: "Cycle 2", exact: true }),
  ).toBeInViewport();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole("button", { name: /Cycle 2 Upcoming/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(picker).toBeHidden();
  await expect(page.getByText("Cycle 1 is in progress")).toHaveCount(0);
  await page.goto(base);
  await expect(
    page.getByRole("progressbar", { name: "Cycle progress" }),
  ).toHaveAttribute("value", "0");
});

test("the conversation picker dismisses after selection and preserves the chat draft on resize", async ({
  page,
}) => {
  const { base, headers } = await setup(page);
  for (let i = 0; i < 20; i++)
    await graphqlRequest(
      page.request,
      "mutation{agentConversationCreate{id}}",
      {},
      headers,
    );
  await page.goto(base + "/agent");
  const picker = page.getByRole("button", {
    name: "Conversations",
    exact: true,
  });
  await expect(picker).toBeInViewport();
  await picker.click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Untitled conversation" })
    .last()
    .click();
  await expect(dialog).toBeHidden();
  const message = page.getByRole("textbox", { name: "Message" });
  await expect(message).toBeInViewport();
  await message.fill("Keep this draft");
  await picker.click();
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole("navigation", { name: "Conversations" }),
  ).toBeVisible();
  await expect(message).toHaveValue("Keep this draft");
});

test("a long issue keeps properties below the description and edits without losing discussion", async ({
  page,
}) => {
  const { base, headers } = await setup(page);
  const { projectCreate } = await graphqlRequest<{
    projectCreate: { id: string };
  }>(
    page.request,
    'mutation {projectCreate(input:{name:"Launch"}){id}}',
    {},
    headers,
  );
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
  const { issueCreate } = await graphqlRequest<{ issueCreate: { id: string } }>(
    page.request,
    'mutation($project:ID!,$status:ID!){issueCreate(input:{title:"Launch task",description:"Long discussion",priority:0,projectId:$project,statusId:$status}){id}}',
    {
      project: projectCreate.id,
      status: selectedWorkspace.issueStatuses.edges[0].node.id,
    },
    headers,
  );
  for (let i = 0; i < 9; i++)
    await graphqlRequest(
      page.request,
      "mutation($id:ID!,$body:String!){issueCommentCreate(input:{issueId:$id,body:$body}){id}}",
      { id: issueCreate.id, body: "Feedback " + i },
      headers,
    );
  await page.goto(base + "/issues/" + issueCreate.id);
  const main = page.getByRole("main");
  await expect(main.getByText("Feedback 8")).toBeVisible();
  await expect(main.getByText("Urgent", { exact: true })).toBeInViewport();
  const project = main.getByRole("combobox", { name: "Project", exact: true });
  await expect(project).toHaveText("Launch");
  await expect(
    main.getByRole("link", { name: "Launch", exact: true }),
  ).toHaveCount(0);
  const more = main
    .locator('[data-slot="page-actions"]')
    .getByRole("button", { name: "More actions" });
  await more.press("Enter");
  await page.getByRole("menuitem", { name: "Link issues" }).click();
  const linker = page.getByRole("dialog", { name: "Link as sub-issues" });
  await expect(linker).toBeVisible();
  await linker.getByRole("button", { name: "Cancel" }).click();
  await expect(linker).toBeHidden();
  const status = main.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(0);
  const comment = page.getByRole("textbox", { name: "Comment", exact: true });
  await comment.fill("Keep this review");
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  const suggestions = main.getByRole("heading", {
    name: "Triage suggestions",
    exact: true,
  });
  await expect(suggestions).toHaveCount(1);
  await title.fill("Discard this title");
  await expect(suggestions).toHaveCount(0);
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(title).toHaveValue("Launch task");
  await expect(suggestions).toHaveCount(1);
  const updatedTitle =
    "Updated task with a title that exceeds the mobile header";
  await title.fill(updatedTitle);
  await page.getByRole("textbox", { name: "Description", exact: true }).click();
  // On macOS, End scrolls the entire viewport instead of moving to the line end.
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowRight" : "End",
  );
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("option", { name: "Insert image" }).click();
  await (
    await chooser
  ).setFiles({
    name: "review.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.locator('input[name="description"]')).toHaveValue(
    /review\.png/,
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    main.getByRole("heading", { name: /Updated task/ }),
  ).toBeVisible();
  await expect(main.getByText("Feedback 8")).toBeVisible();
  await expect(comment).toHaveValue("Keep this review");
  await expect(suggestions).toHaveCount(1);
  await expect(main.getByRole("img", { name: "review.png" })).toBeVisible();
  const heading = main.getByRole("heading", { name: /Updated task/ });
  await expect(heading).toHaveCSS("white-space", "nowrap");
  await heading.getByRole("button").click();
  const fullTitle = page.getByRole("dialog");
  await expect(fullTitle).toContainText(updatedTitle);
  await page.keyboard.press("Escape");
  await expect(fullTitle).toBeHidden();
  await expect(comment).toHaveValue("Keep this review");
  await page.reload();
  await expect(main.getByText("Urgent", { exact: true })).toBeInViewport();
  await expect(project).toHaveText("Launch");
  await page.goto(base + "/projects/" + projectCreate.id);
  await expect(main.getByText("Priority", { exact: true })).toBeInViewport();
  await expect(main.getByRole("link", { name: updatedTitle })).toBeVisible();
  await graphqlRequest(
    page.request,
    "mutation($id:ID!){issueArchive(id:$id){id}}",
    { id: issueCreate.id },
    headers,
  );
  await page.goto(base + "/issues/" + issueCreate.id);
  await expect(
    main.getByRole("heading", { name: /Updated task/ }),
  ).toBeVisible();
  await expect(more).toHaveCount(0);
  await expect(title).toHaveCount(0);
  await expect(status).toHaveCount(0);
  const properties = main.getByRole("region", { name: "Properties" });
  await expect(properties.getByText("Launch", { exact: true })).toBeVisible();
  await expect(properties.getByRole("link")).toHaveCount(0);
});

test.describe("touch headers", () => {
  test.use({ hasTouch: true });
  test("a clipped project name opens on tap and closes on an outside tap", async ({
    page,
  }) => {
    const { base, headers } = await setup(page);
    await page.setViewportSize({ width: 320, height: 740 });
    const name = "移动端体验升级与工作区导航优化计划";
    const { projectCreate } = await graphqlRequest<{
      projectCreate: { id: string };
    }>(
      page.request,
      "mutation($name:String!){projectCreate(input:{name:$name}){id}}",
      { name },
      headers,
    );
    await page.goto(base + "/projects/" + projectCreate.id);
    const heading = page.getByRole("heading", { name, exact: true });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS("white-space", "nowrap");
    await heading.getByRole("button").tap();
    const popup = page.getByRole("dialog");
    await expect(popup).toHaveText(name);
    await page.getByText("Priority", { exact: true }).tap();
    await expect(popup).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(heading.getByRole("button")).toHaveCount(0);
    await expect(heading).toHaveText(name);
  });
});

test("mobile headers group the primary link and secondary links in one menu", async ({
  page,
}) => {
  const { base } = await setup(page);
  await page.goto(base + "/settings/members");
  const actions = page.locator('[data-slot="page-actions"]');
  const more = actions.getByRole("button", { name: "More actions" });
  for (const width of [390, 740]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(more).toBeVisible();
    await expect(actions.locator("a:visible, button:visible")).toHaveCount(1);
    expect(await more.boundingBox()).toEqual({
      x: width - 56,
      y: 12,
      width: 40,
      height: 40,
    });
    await more.press("Enter");
    await expect(page.getByRole("menuitem")).toHaveText(["Invite", "Create"]);
    await page.keyboard.press("Escape");
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(actions.getByRole("link", { name: "Invite" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await more.click();
  await page.getByRole("menuitem", { name: "Invite" }).click();
  await expect(page).toHaveURL(base + "/settings/members/invite");
});

test("edits issue properties and content together, preserving drafts and submitting only changes", async ({
  page,
}) => {
  const { base, headers } = await setup(page);
  const { issueCreate } = await graphqlRequest<{ issueCreate: { id: string } }>(
    page.request,
    'mutation {issueCreate(input:{title:"Publish release notes",priority:2,description:"**Prepare notes**",dueDate:"2027-03-14"}){id}}',
    {},
    headers,
  );
  const updates: Array<unknown> = [];
  await page.route("**/api/graphql", async (route) => {
    const request = route.request().postDataJSON();
    if (request?.operationName === "IssueUpdate") {
      updates.push(request.variables.input);
      if (updates.length === 1)
        return route.fulfill({ json: { errors: [{ message: "Try again" }] } });
    }
    await route.continue();
  });
  await page.goto(base + "/issues/" + issueCreate.id);
  const main = page.getByRole("main");
  const properties = main.getByRole("region", { name: "Properties" });
  const title = main.getByRole("textbox", { name: "Title", exact: true });
  const priority = properties.getByRole("combobox", { name: "Priority" });
  const status = properties.getByRole("combobox", { name: "Status" });
  const due = properties.getByRole("button", { name: "Due date", exact: true });
  const bar = page.locator('[data-slot="save-bar"]');
  await expect(priority).toHaveText("Medium");
  await expect(priority.locator('svg[data-priority="2"] rect')).toHaveCount(3);
  await expect(status.locator("svg[data-status=BACKLOG] circle")).toBeVisible();
  await expect(status).toContainText("Backlog");
  await expect(bar).toHaveCount(0);
  await main.getByText("Prepare notes", { exact: true }).click();
  const description = main.getByRole("textbox", {
    name: "Description",
    exact: true,
  });
  await expect(description).toBeFocused();
  await description.fill("Draft notes");
  await priority.press("Enter");
  await expect(
    page
      .getByRole("option", { name: "Urgent" })
      .locator('svg[data-priority="0"]'),
  ).toBeVisible();
  await page.getByRole("option", { name: "Urgent" }).click();
  await expect(bar).toBeVisible();
  await due.click();
  await page
    .getByLabel("Due date", { exact: true })
    .and(page.locator("input"))
    .fill("2027-04-01");
  await page.keyboard.press("Escape");
  await expect(due.locator("time")).toHaveAttribute("datetime", "2027-04-01");
  await bar.getByRole("button", { name: "Discard" }).click();
  await expect(due.locator("time")).toHaveAttribute("datetime", "2027-03-14");
  await expect(priority).toHaveText("Medium");
  await expect(
    main.locator("strong", { hasText: "Prepare notes" }),
  ).toBeVisible();
  expect(updates).toHaveLength(0);
  await page.setViewportSize({ width: 1280, height: 850 });
  await priority.click();
  await page.getByRole("option", { name: "Urgent" }).click();
  await title.fill("Updated release notes");
  await page.locator('[data-slot="breadcrumb-action"]').click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel" })
    .click();
  const save = bar.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(title).toHaveValue("Updated release notes");
  await expect(priority).toHaveText("Urgent");
  await save.click();
  await expect(bar).toHaveCount(0);
  expect(updates).toEqual(
    Array(2).fill({ title: "Updated release notes", priority: 0 }),
  );
  await page.reload();
  await expect(title).toHaveValue("Updated release notes");
  await expect(priority).toHaveText("Urgent");
  await expect(bar).toHaveCount(0);
});

test("issue properties search and save single choices together", async ({
  page,
}) => {
  const { base, headers } = await setup(page);
  const { child, parent } = await graphqlRequest<{
    child: { id: string };
    parent: { number: number };
  }>(
    page.request,
    'mutation {parent:issueCreate(input:{title:"Planning"}){number} child:issueCreate(input:{title:"Make notes"}){id}}',
    {},
    headers,
  );
  await graphqlRequest(
    page.request,
    'mutation {projectCreate(input:{name:"Zephyr"}){id}}',
    {},
    headers,
  );
  for (let start = 0; start < 30; start += 5) {
    const projects = Array.from(
      { length: 5 },
      (_, i) => `p${i}:projectCreate(input:{name:"Project ${start + i}"}){id}`,
    ).join(" ");
    await graphqlRequest(
      page.request,
      "mutation {" + projects + "}",
      {},
      headers,
    );
  }
  await page.goto(base + "/issues/" + child.id);
  const properties = page.getByRole("region", { name: "Properties" });
  const picker = (name: string) =>
    properties.getByRole("combobox", { name, exact: true });
  const input = page.locator("input[role=combobox][aria-expanded=true]");
  const open = async (name: string) => {
    await picker(name).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
  };
  const search = async (operation: string, query: string) => {
    const request = page.waitForRequest((req) => {
      if (!req.url().endsWith("/api/graphql") || req.method() !== "POST")
        return false;
      const data = req.postDataJSON();
      return (
        data?.operationName === operation && data.variables?.query === query
      );
    });
    await input.fill(query);
    await request;
  };
  await open("Status");
  await expect(input).toHaveAccessibleName("Search Status");
  await input.fill("cancelled");
  await input.press("Escape");
  await expect(input).toBeHidden();
  await open("Status");
  await expect(page.getByRole("option", { name: "In progress" })).toBeVisible();
  await input.fill("missing");
  await expect(page.getByText("No matching results")).toBeVisible();
  await search("IssueWorkspaceIssueStatuses", "progress");
  await expect(page.getByRole("option", { name: "In progress" })).toBeVisible();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(input).toBeHidden();
  await expect(picker("Status")).toHaveText("In progress");
  const avatar = picker("Assignee").locator('[data-slot="avatar"]');
  await expect(avatar).toHaveCount(0);
  await open("Assignee");
  const name = "E2E Administrator";
  await search("ActiveWorkspaceMembers", name);
  const assignee = page.getByRole("option", { name, exact: true });
  await expect(assignee.locator('[data-slot="avatar"]')).toBeVisible();
  await assignee.click();
  await expect(avatar).toBeVisible();
  await open("Parent issue");
  await expect(page.getByRole("option", { name: /Make notes/ })).toHaveCount(0);
  await search("IssueParentChoices", "#" + parent.number);
  await page.getByRole("option", { name: /Planning/ }).click();
  await open("Project");
  await expect(
    page.getByRole("button", { name: "Load more projects" }),
  ).toBeVisible();
  await search("IssueProjectChoices", "Zephyr");
  await page.getByRole("option", { name: "Zephyr" }).click();
  await expect(picker("Project")).toHaveText("Zephyr");
  await open("Project");
  await page.keyboard.press("Escape");
  await expect(input).toBeHidden();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-slot="save-bar"]')).toHaveCount(0);
  await page.reload();
  await expect(picker("Status")).toHaveText("In progress");
  await expect(picker("Assignee")).toContainText(name);
  await expect(avatar).toBeVisible();
  await open("Assignee");
  await page.getByRole("option", { name: "Unassigned", exact: true }).click();
  await expect(avatar).toHaveCount(0);
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(avatar).toBeVisible();
  await expect(picker("Parent issue")).toContainText("Planning");
  await expect(picker("Project")).toHaveText("Zephyr");
  await expect(properties.getByRole("link")).toHaveCount(0);
  await open("Project");
  await page.getByRole("option", { name: "No project" }).click();
  await expect(picker("Project")).toHaveText("Project");
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(picker("Project")).toHaveText("Zephyr");

  await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh"));
  await page.reload();
  await page
    .getByRole("combobox", { name: "状态", exact: true })
    .first()
    .click();
  await search("IssueWorkspaceIssueStatuses", "进行中");
  await expect(page.getByRole("option", { name: "进行中" })).toBeVisible();
});
