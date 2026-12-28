import { expect, test } from "@playwright/test";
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
  await page.getByRole("button", { name: "Enable cycles" }).click();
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

test("a long issue keeps properties first, links to the project and edits without losing discussion", async ({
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
  await expect(
    main.getByRole("link", { name: "Launch", exact: true }),
  ).toHaveAttribute("href", base + "/projects/" + projectCreate.id);
  const more = main
    .locator('[data-slot="page-actions"]')
    .getByRole("button", { name: "More actions" });
  await more.click();
  const edit = page.getByRole("menuitem", { name: "Edit issue", exact: true });
  await expect(edit).toHaveText("Edit");
  await page.keyboard.press("Escape");
  const comment = page.getByRole("textbox", { name: "Comment", exact: true });
  await comment.fill("Keep this review");
  await more.click();
  await edit.click();
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await title.fill("Discard this title");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await more.click();
  await edit.click();
  await expect(title).toHaveValue("Launch task");
  const updatedTitle =
    "Updated task with a title that exceeds the mobile header";
  await title.fill(updatedTitle);
  const chooser = page.waitForEvent("filechooser");
  await page
    .locator("form")
    .filter({ has: title })
    .getByRole("button", { name: "Insert image" })
    .click();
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
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
    /review\.png/,
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    main.getByRole("heading", { name: /Updated task/ }),
  ).toBeVisible();
  await expect(main.getByText("Feedback 8")).toBeVisible();
  await expect(comment).toHaveValue("Keep this review");
  await expect(
    page.getByRole("heading", { name: "Files in description" }),
  ).toBeVisible();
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
  await main.getByRole("link", { name: "Launch", exact: true }).click();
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
