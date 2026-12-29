import { expect, test } from "@playwright/test";
import { graphqlRequest } from "./utils/graphql.js";
import { sortList } from "./utils/data-filter.js";

import { registerUserByApi, signInAsE2eAdministrator } from "./utils/auth.js";
import { uniqueSeed } from "./utils/unique.js";
import {
  addWorkspaceMemberByApi,
  createWorkspaceByApi,
} from "./utils/workspace.js";

test("manages issue labels and comments in the selected workspace", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project content");
  const other = await createWorkspaceByApi(page, "Other project content");

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("link", { name: "Labels", exact: true }).click();
  await expect(page).toHaveURL(
    `/workspaces/${workspace.slug}/settings/issue-labels`,
  );
  await page.getByRole("button", { name: "Create label", exact: true }).click();
  await page.getByLabel("Label name").fill("Release");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("Release", { exact: true })).toBeVisible();

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Prepare the launch");
  await page
    .getByLabel("Description", { exact: true })
    .pressSequentially("**Launch checklist**");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Prepare the launch" }).click();
  await expect(
    page.locator("strong", { hasText: "Launch checklist" }),
  ).toBeVisible();
  const issuePath = new URL(page.url()).pathname;
  const addLabels = page.getByRole("button", {
    name: "Add labels",
    exact: true,
  });
  await expect(addLabels).toHaveText("");
  await addLabels.click();
  await page.getByRole("checkbox", { name: "Release" }).check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-slot="save-bar"]')).toHaveCount(0);
  await expect(page.getByText("Release", { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Release" })).toHaveCount(0);

  await page.getByLabel("Comment", { exact: true }).fill("Ship it Thursday.");
  await page.getByRole("button", { name: "Post comment" }).click();
  const comment = page
    .getByRole("listitem")
    .filter({ hasText: "Ship it Thursday." });
  await comment.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByRole("listitem").filter({
    has: page.getByRole("textbox", { name: "Comment", exact: true }),
  });
  await editor.getByLabel("Comment", { exact: true }).fill("Ship it Friday.");
  await expect(
    editor.getByRole("button", { name: "Reply", exact: true }),
  ).toBeDisabled();
  await expect(
    editor.getByRole("button", { name: "Delete", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const revised = page
    .getByRole("listitem")
    .filter({ hasText: "Ship it Friday." });
  await expect(revised).toBeVisible();
  await revised.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(revised).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Post comment" }),
  ).toBeVisible();
  await expect(page.getByText("No comments yet.")).toHaveCount(0);

  await page.goto(issuePath.replace(workspace.slug, other.slug));
  await expect(page.getByRole("alert")).toContainText(
    "Could not load this issue.",
  );
  await expect(page.getByText("Launch checklist", { exact: true })).toHaveCount(
    0,
  );
});

test("manages scoped skills from the settings table and compact list", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Skill settings");
  const other = await createWorkspaceByApi(page, "Other skill settings");
  await page.goto(`/workspaces/${workspace.slug}/settings/agent-skills`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Release checklist");
  await page.getByLabel("Slug", { exact: true }).fill("release-checklist");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Guidance for a release.");
  await page
    .getByLabel("Instructions")
    .fill("Start by checking open incidents.");
  await page
    .getByRole("checkbox", { name: "Share with the workspace" })
    .check();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const title = page.getByRole("link", {
    name: "Release checklist",
    exact: true,
  });
  const row = page.getByRole("row").filter({ has: title });
  await expect(row).toContainText("Workspace");
  await expect(row).toContainText("release-checklist");
  await expect(row).toContainText("Guidance for a release.");
  const header = page.getByRole("columnheader", { name: "Title", exact: true });
  const textLeft = (element: Element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().left;
  };
  expect(await title.evaluate(textLeft)).toBeCloseTo(
    await header.evaluate(textLeft),
    0,
  );
  await title.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/settings\/agent-skills\/[^/?]+$/);
  const instructions = page.getByRole("textbox", { name: "Instructions" });
  const back = page.getByRole("link", { name: "Agent skills", exact: true });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(instructions).toHaveValue("Start by checking open incidents.");
  await expect(
    page.getByRole("dialog", { name: "Release checklist" }),
  ).toHaveCount(0);
  await instructions.fill("Check the incident queue.");
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(instructions).toHaveValue("Start by checking open incidents.");
  await instructions.fill("Check the incident queue.");
  await save.click();
  await expect(save).toBeHidden();
  await instructions.fill("Another draft");
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(instructions).toHaveValue("Check the incident queue.");
  await page.reload();
  await expect(instructions).toHaveValue("Check the incident queue.");
  await back.click();
  await sortList(page, "Title", "Descending");
  await expect(page).toHaveURL(/TITLE/);
  const search = page.getByRole("combobox", { name: "Search skills" });
  await search.fill("unrelated");
  await search.press("Enter");
  await expect(page.getByText("No matching results")).toBeVisible();
  await search.fill("release");
  await search.press("Enter");
  await expect(row).toBeVisible();
  const listUrl = page.url();
  await row.getByText("release-checklist", { exact: true }).click();
  await expect(instructions).toHaveValue("Check the incident queue.");
  await back.click();
  await expect(page).toHaveURL(listUrl);
  await page.goto(`/workspaces/${other.slug}/settings/agent-skills`);
  await expect(page.getByText("No skills yet.")).toBeVisible();

  await page.setViewportSize({ width: 375, height: 780 });
  await page.goto(`/workspaces/${workspace.slug}/settings/agent-skills`);
  const item = page.getByRole("listitem").filter({ has: title });
  await expect(item.locator('[data-list-slot="title"]')).toContainText(
    "Release checklist",
  );
  await expect(item).toContainText("Workspace");
  await expect(item).toContainText("Slug");
  expect(await title.evaluate(textLeft)).toBeCloseTo(
    await item.getByText("Slug", { exact: true }).evaluate(textLeft),
    0,
  );
  await item.getByRole("button", { name: "Open row actions" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Share with the workspace" })
    .uncheck();
  await save.click();
  await expect(save).toBeHidden();
  await back.click();
  await expect(item).toContainText("Personal");
  await item.getByRole("button", { name: "Open row actions" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("No skills yet.")).toBeVisible();
});

test("shared skills use the same editor for readers without write access", async ({
  page,
  browser,
}) => {
  const owner = await browser.newPage();
  try {
    await signInAsE2eAdministrator(owner);
    const workspace = await createWorkspaceByApi(owner, "Shared skill");
    const email = uniqueSeed("skill-reader") + "@example.com";
    await registerUserByApi(page.request, { email, name: "Reader" });
    const id = await addWorkspaceMemberByApi(owner, workspace.id, email);
    await graphqlRequest(
      owner.request,
      "mutation ($id: ID!) {workspaceMemberPermissionsSet(id:$id,input:{permissions:[AGENT_SKILL__READ]}) {id}}",
      { id },
      { "x-workspace": workspace.id },
    );
    await graphqlRequest(
      owner.request,
      'mutation {agentSkillCreate(input:{name:"release",title:"Release",description:"Notes",instructions:"Write notes.",shared:true}){id}}',
      {},
      { "x-workspace": workspace.slug },
    );
    await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh"));
    await page.goto(`/workspaces/${workspace.slug}/settings/agent-skills`);
    await expect(
      page.getByRole("heading", { name: "智能体技能", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("columnheader", { name: "标题", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "打开行操作" })).toHaveCount(
      0,
    );
    await expect(page.getByRole("checkbox", { name: "选择行" })).toHaveCount(0);
    await page.getByRole("link", { name: "Release", exact: true }).click();
    await expect(page.getByLabel("标题", { exact: true })).toHaveJSProperty(
      "readOnly",
      true,
    );
    await expect(page.getByLabel("标识", { exact: true })).toHaveValue(
      "release",
    );
    await expect(page.getByLabel("指令", { exact: true })).toHaveJSProperty(
      "readOnly",
      true,
    );
    await expect(
      page.getByRole("button", { name: "保存", exact: true }),
    ).toHaveCount(0);
  } finally {
    await owner.close();
  }
});

test("searching skills resets the cursor and preserves workspace scope", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const { slug } = await createWorkspaceByApi(page, "Skill pagination");
  await graphqlRequest(
    page.request,
    `mutation {
    a: agentSkillCreate(input: {name:"alpha", title:"Release notes", description:"Notes", instructions:"Write notes."}) { id }
    b: agentSkillCreate(input: {name:"bravo", title:"Bug report", description:"Bugs", instructions:"Report bugs."}) { id }
  }`,
    {},
    { "x-workspace": slug },
  );
  await page.goto(`/workspaces/${slug}/settings/agent-skills?first=1`);
  const first = page.getByRole("row").filter({ hasText: "Release notes" });
  const second = page.getByRole("row").filter({ hasText: "Bug report" });
  await expect(first).toBeVisible();
  await expect(second).toBeHidden();
  await first.getByRole("checkbox").click();
  const selection = page.getByRole("group", { name: "Bulk actions" });
  await expect(selection.getByText("1 selected")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(second).toBeVisible();
  await expect(selection).toBeHidden();
  await expect(second.getByRole("checkbox")).not.toBeChecked();
  await expect(first).toBeHidden();
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(first).toBeVisible();
  await expect(page).toHaveURL(/before=/);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(second).toBeVisible();
  await expect(page).toHaveURL(/after=/);
  await page.getByRole("button", { name: "Display options" }).click();
  await page.getByRole("tab", { name: "Columns" }).click();
  await page.getByRole("checkbox", { name: "Description" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/columns=/);
  await expect(second).toBeVisible();
  const secondPage = page.url();
  await second.getByRole("link", { name: "Bug report" }).click();
  await page.getByRole("link", { name: "Agent skills", exact: true }).click();
  await expect(page).toHaveURL(secondPage);
  await expect(second).toBeVisible();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.getByRole("checkbox", { name: "Select row", exact: true }).click();
  await selection.getByRole("button", { name: "1 selected" }).click();
  await page
    .getByRole("menuitem", { name: "Select all matching items" })
    .click();
  await expect(
    selection.getByText("All matching items selected"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(page.getByText("Release notes", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Select row", exact: true }),
  ).toBeChecked();
  // With only one visible row, leaving select-all also clears the toolbar.
  const check = page.getByRole("checkbox", { name: "Select row", exact: true });
  await check.click();
  await expect(selection).toBeHidden();
  await expect(check).not.toBeChecked();
  await check.click();
  await selection.getByRole("button", { name: "1 selected" }).click();
  await page
    .getByRole("menuitem", { name: "Select all matching items" })
    .click();
  await expect(
    selection.getByText("All matching items selected"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Bug report", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(
    selection.getByText("All matching items selected"),
  ).toBeVisible();
  const search = page.getByRole("combobox", { name: "Search skills" });
  await search.fill("Release no");
  const read = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/graphql") &&
      req.postDataJSON()?.operationName === "WorkspaceAgentSkillsList" &&
      req.postDataJSON().variables.query,
  );
  await search.press("Enter");
  const request = await read;
  expect(request.headers()["x-workspace"]).toBe(slug);
  const { variables } = request.postDataJSON();
  await expect(selection).toBeHidden();
  expect(variables.query).toBe('"Release no*"');
  expect(variables.after).toBeUndefined();
  await expect(first).toBeVisible();
  await expect(second).toBeHidden();
});

test("deletes used and unused workspace files", async ({ page }) => {
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=",
    "base64",
  );
  const png = { name: "checklist.png", mimeType: "image/png", buffer: image };

  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "File attachments");
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Image checklist");
  await page.getByRole("textbox", { name: "Description", exact: true }).click();
  await page.keyboard.type("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("option", { name: "Insert image" }).click();
  await (await chooser).setFiles(png);
  await expect(page.locator('input[name="description"]')).toHaveValue(
    /!\[checklist\.png\]\(\/files\/.+\?token=.+\)/,
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Image checklist" }).click();
  const embedded = page.getByRole("img", { name: png.name });
  await expect(embedded).toHaveAttribute("src", /^\/files\/.*\?token=.*#file=/);
  await expect
    .poll(() => embedded.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1);
  await expect(
    page.getByRole("link", { name: png.name, exact: true }),
  ).toHaveCount(0);

  const issueUrl = page.url();
  await page.goto(`/workspaces/${workspace.slug}/files`);
  const used = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: png.name, exact: true }) });
  await expect(used).toContainText(/image\/png.*In use/);
  await page.setViewportSize({ width: 390, height: 844 });
  const file = page.getByRole("listitem").filter({ hasText: png.name });
  await expect(file.locator('[data-list-slot="title"]')).toHaveText(png.name);
  await expect(
    file.locator('[data-list-slot="field"]').filter({ hasText: "Media type" }),
  ).toContainText(png.mimeType);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(used).toBeVisible();
  await page.getByRole("button", { name: "Upload file" }).click();
  const upload = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Select file" }).click();
  await (await upload).setFiles({ ...png, name: "unused.png" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const unused = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: "unused.png" }) });
  await expect(unused).toContainText(/image\/png.*Unused/);
  await expect(page.locator('[data-slot="page-primary-action"]')).toHaveText(
    "Upload file",
  );
  await sortList(page, "Filename", "Ascending");
  const bar = page.locator('[data-slot="data-filter-views"]');
  await expect(
    bar.getByRole("combobox", { name: "Search files" }),
  ).toHaveAttribute("placeholder", "Search files");
  await expect(
    bar.getByRole("button", { name: "Display options" }),
  ).toBeVisible();
  const picker = bar.getByRole("button", { name: /^View:/ });
  await expect(picker).toHaveAccessibleName("View: All");
  await picker.click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "All",
    "In use",
    "Unused",
  ]);
  await page.getByRole("menuitemradio", { name: "In use" }).click();
  await expect(used).toBeVisible();
  await expect(unused).toHaveCount(0);
  await picker.click();
  await page.getByRole("menuitemradio", { name: "Unused" }).click();
  await expect(unused).toBeVisible();
  await expect(used).toHaveCount(0);
  await page.reload();
  await expect(picker).toHaveAccessibleName("View: Unused");
  await expect(unused).toBeVisible();
  await expect(used).toHaveCount(0);
  await picker.click();
  await page.getByRole("menuitemradio", { name: "All" }).click();
  await expect(used).toBeVisible();
  await expect(unused).toBeVisible();
  await page.getByRole("checkbox", { name: "Select all rows" }).click();
  const selection = page.getByRole("group", { name: "Bulk actions" });
  await selection.getByRole("button", { name: "Delete" }).click();
  const warning = page.getByRole("alertdialog", { name: "Delete 2 items?" });
  await expect(warning).toContainText("Some files are in use");
  await warning.getByRole("button", { name: "Cancel" }).click();
  await selection.getByRole("button", { name: "2 selected" }).click();
  await page.getByRole("menuitem", { name: "Unselect all" }).click();
  await expect(selection).toBeHidden();
  await page.getByRole("button", { name: "Search and filter" }).click();
  await page.getByRole("option", { name: "File usage" }).click();
  await page.getByRole("button", { name: "Unused", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(used).toHaveCount(0);
  await expect(unused).toBeVisible();
  await unused.getByRole("button", { name: "Open row actions" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(unused).toHaveCount(0);

  await page.getByRole("button", { name: /File usage is Unused/ }).click();
  await page.getByRole("button", { name: "In use", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(used).toContainText(/image\/png.*In use/);
  await expect(unused).toHaveCount(0);
  await used.getByRole("button", { name: "Open row actions" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    "Issues, projects and comments that use this file",
  );
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(used).toHaveCount(0);
  const missing = page.waitForResponse(
    (res) => new URL(res.url()).pathname === "/files/404",
  );
  await page.goto(issueUrl);
  expect((await missing).status()).toBe(404);
  await expect(embedded).toHaveAttribute("src", "/files/404");
});

test("submits a workspace file with the staged upload URL", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "File upload");
  await page.goto(`/workspaces/${workspace.slug}/files`);
  await page.getByRole("button", { name: "Upload file" }).click();
  // Browser CI runs without object storage. Exercise the form and both upload stages.
  const url = new URL("/test-upload", page.url()).href;
  const resourceUrl = url + "/preview";
  await page.route(url, (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/graphql", async (route) => {
    const operation = route.request().postDataJSON()?.operationName;
    if (operation === "TemporaryFileUploadCreate") {
      await route.fulfill({
        json: {
          data: {
            temporaryFileUploadCreate: [{ url, resourceUrl, fields: [] }],
          },
        },
      });
    } else if (operation === "WorkspaceFileCreate") {
      await route.fulfill({
        json: { data: { workspaceFileCreate: { id: "test-file" } } },
      });
    } else if (operation === "FileImportStatus") {
      await route.fulfill({
        json: {
          data: {
            currentWorkspace: {
              id: workspace.id,
              file: { status: "READY", url: resourceUrl },
            },
          },
        },
      });
    } else await route.continue();
  });
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Select file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("sample"),
  });
  await expect(page.getByText("sample.txt", { exact: true })).toBeVisible();
  const request = page.waitForRequest(
    (r) =>
      r.method() === "POST" &&
      r.url().endsWith("/api/graphql") &&
      r.postDataJSON()?.operationName === "WorkspaceFileCreate",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await request).postDataJSON().variables.input).toEqual({
    originalSource: resourceUrl,
    filename: "sample.txt",
    alt: null,
  });
  await expect(page.getByRole("button", { name: "Select file" })).toHaveCount(
    0,
  );
});
