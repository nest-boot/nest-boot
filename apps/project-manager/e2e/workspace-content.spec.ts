import { expect, test } from "@playwright/test";
import { sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";

test("manages issue labels, comments, and skills in the selected workspace", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project content");
  const other = await createWorkspaceByApi(page, "Other project content");

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("link", { name: "Issue labels", exact: true }).click();
  await expect(page).toHaveURL(
    `/workspaces/${workspace.slug}/settings/issue-labels`,
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Label name").fill("Release");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("Release", { exact: true })).toBeVisible();

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Prepare the launch");
  await page
    .getByLabel("Description", { exact: true })
    .fill("**Launch checklist**");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Prepare the launch" }).click();
  await expect(
    page.locator("strong", { hasText: "Launch checklist" }),
  ).toBeVisible();
  const issuePath = new URL(page.url()).pathname;
  const editLabels = page.getByRole("button", {
    name: "Edit labels",
    exact: true,
  });
  await expect(editLabels).toHaveText("Edit");
  await editLabels.click();
  await page.getByRole("checkbox", { name: "Release" }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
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
  await expect(page.getByText("No comments yet.")).toBeVisible();

  await page.goto(`/workspaces/${workspace.slug}/agent-skills`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Skill title").fill("Release checklist");
  await page.getByLabel("Skill name").fill("release-checklist");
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
  await page
    .getByText("Release checklist", { exact: false })
    .filter({ hasText: "Workspace" })
    .click();
  await expect(
    page.getByText("Start by checking open incidents."),
  ).toBeVisible();

  await page.goto(`/workspaces/${other.slug}/agent-skills`);
  await expect(page.getByText("No skills yet.")).toBeVisible();
  await page.goto(issuePath.replace(workspace.slug, other.slug));
  await expect(page.getByRole("alert")).toContainText(
    "Could not load this issue.",
  );
  await expect(page.getByText("Launch checklist", { exact: true })).toHaveCount(
    0,
  );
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
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Insert image" }).click();
  await (await chooser).setFiles(png);
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
    /!\[checklist\.png\]\(<\/files\/.+\?token=.+>\)/,
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("link", { name: "Image checklist" }).click();
  const embedded = page.getByRole("img", { name: png.name });
  await expect(embedded).toHaveAttribute("src", /^\/files\/.*\?token=.*#file=/);
  await expect
    .poll(() => embedded.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1);
  await expect(
    page.getByRole("heading", { name: "Files in description" }),
  ).toBeVisible();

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
  await page.getByRole("button", { name: "Add Filter" }).click();
  await page.getByRole("menuitem", { name: "File usage" }).click();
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
