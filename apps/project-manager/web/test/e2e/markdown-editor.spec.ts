import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import type { Page } from "@playwright/test";

async function openEditor(page: Page, description = "") {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Markdown audit");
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
  const { issueCreate } = await graphqlRequest<{ issueCreate: { id: string } }>(
    page.request,
    'mutation ($status: ID!, $body:String!) { issueCreate(input: {title:"Audit",statusId:$status,description:$body}) { id } }',
    {
      status: selectedWorkspace.issueStatuses.edges[0].node.id,
      body: description,
    },
    headers,
  );
  await page.goto(
    "/workspaces/" + workspace.slug + "/issues/" + issueCreate.id,
  );
  const body = page.getByRole("textbox", { name: "Description", exact: true });
  await expect(body).toBeVisible();
  return body;
}
const bytes =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=";
const save = (page: Page) =>
  page
    .locator('[data-slot="save-bar"]')
    .getByRole("button", { name: "Save", exact: true });
async function mockWriting(page: Page, resource: "issues" | "projects") {
  const requests: Array<unknown> = [];
  await page.route("**/" + resource + "/writing", (route) => {
    expect(route.request().headers()["x-workspace"]).toBe(
      page.url().split("/workspaces/")[1].split("/")[0],
    );
    requests.push(route.request().postDataJSON());
    const chunks = [
      { type: "start" },
      { type: "text-start", id: "suggestion" },
      { type: "text-delta", id: "suggestion", delta: "Fi" },
      { type: "text-delta", id: "suggestion", delta: "nal" },
      { type: "text-end", id: "suggestion" },
      { type: "finish", finishReason: "stop" },
    ];
    return route.fulfill({
      contentType: "text/event-stream",
      body:
        chunks
          .map((chunk) => "data: " + JSON.stringify(chunk) + "\n\n")
          .join("") + "data: [DONE]\n\n",
    });
  });
  return requests;
}

test("creates a Markdown project, reviews an edit and saves the formatted description", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Project writing");
  await page.goto("/workspaces/" + workspace.slug + "/projects");
  const requests = await mockWriting(page, "projects");
  const create = page.getByRole("button", { name: "Create", exact: true });
  await create.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("New project");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-slot="card"]')).toHaveCount(0);
  await expect(page).toHaveURL(
    (url) => url.pathname === `/workspaces/${workspace.slug}/projects`,
  );
  await dialog.getByLabel("Name", { exact: true }).fill("Release notes");
  const body = dialog.getByRole("textbox", {
    name: "Description",
    exact: true,
  });
  await expect(body).toHaveCSS("min-height", "96px");
  await body.click();
  await page.keyboard.insertText("x".repeat(5001));
  const message = "Content cannot exceed 5,000 characters.";
  await expect(page.getByText(message)).toBeVisible();
  await expect(body).toHaveAttribute("aria-invalid", "true");
  await expect(body).toHaveAccessibleDescription(message);
  await expect(create).toBeDisabled();
  await body.press("ControlOrMeta+z");
  await expect(page.locator("input[name=description]")).toHaveValue("");
  await expect(body).toHaveAccessibleDescription("");
  await expect(body).toHaveAttribute("aria-invalid", "false");
  await body.pressSequentially("Draft **release**");
  await expect(body.locator("strong")).toHaveText("release");
  await create.click();
  await expect(
    page.getByRole("heading", { name: "Release notes" }),
  ).toBeVisible();
  await expect(
    page.locator("p strong").filter({ hasText: "release" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await expect(body.locator("strong")).toHaveText("release");
  await body
    .getByText("Draft", { exact: true })
    .dblclick({ position: { x: 12, y: 8 } });
  await page.getByRole("button", { name: "Rewrite", exact: true }).click();
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await expect(apply).toBeVisible();
  expect(requests).toEqual([{ action: "REWRITE", text: "Draft" }]);
  const markdown = page.locator("input[name=description]");
  await expect(markdown).toHaveValue("Draft **release**");
  await apply.click();
  await expect(markdown).toHaveValue("Final **release**");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(body).toHaveCount(0);
  await page.reload();
  const saved = page.locator("p").filter({ hasText: "Final release" });
  await expect(saved.locator("strong")).toHaveText("release");
});

test("reviews only the selected passage and saves the accepted edit", async ({
  page,
}) => {
  const body = await openEditor(page, "Draft release");
  const requests = await mockWriting(page, "issues");
  await body
    .getByText("Draft release", { exact: true })
    .dblclick({ position: { x: 12, y: 8 } });
  await expect
    .poll(() => page.evaluate(() => window.getSelection()?.toString()))
    .toBe("Draft");
  await page.getByRole("button", { name: "Polish", exact: true }).click();
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await expect(apply).toBeVisible();
  expect(requests).toEqual([{ action: "POLISH", text: "Draft" }]);
  await expect(page.locator("input[name=description]")).toHaveValue(
    "Draft release",
  );
  await expect(save(page)).toHaveCount(0);
  await apply.click();
  await expect(page.locator("input[name=description]")).toHaveValue(
    "Final release",
  );
  await save(page).click();
  await expect(save(page)).toHaveCount(0);
  await page.reload();
  await expect(body).toHaveText("Final release");
});

test("adds files separately from Markdown and supports discarding removal", async ({
  page,
}) => {
  const body = await openEditor(page, "Intro");
  const attach = page.getByRole("button", { name: "Attach file" });
  await expect(attach).toHaveText("Attach file");
  await expect(attach).toHaveCSS("border-style", "dashed");
  const chooser = page.waitForEvent("filechooser");
  await attach.click();
  await (
    await chooser
  ).setFiles([
    {
      name: "report.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Review"),
    },
    {
      name: "photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(bytes, "base64"),
    },
  ]);
  const attachment = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "photo.png" }),
  });
  await expect(attachment).toHaveCSS("border-style", "solid");
  await expect(attach).toBeEnabled();
  await expect(body.getByRole("img")).toHaveCount(0);
  await expect(page.locator("input[name=description]")).toHaveValue("Intro");
  await save(page).click();
  await expect(save(page)).toHaveCount(0);
  await page.reload();
  const photo = page.getByRole("link", { name: "photo.png" });
  const remove = page.getByRole("button", {
    name: "Remove attachment photo.png",
  });
  await expect(photo).toBeVisible();
  await remove.click();
  await expect(photo).toHaveCount(0);
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(photo).toBeVisible();
  await remove.click();
  await save(page).click();
  await expect(save(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: "report.txt" })).toBeVisible();
  await expect(photo).toHaveCount(0);
});
test("groups separate title, description, properties and attachments without block dragging", async ({
  page,
}) => {
  const body = await openEditor(page);
  const card = page.locator('[data-slot="card"]').filter({ has: body });
  const title = card.getByRole("textbox", { name: "Title", exact: true });
  const properties = card.getByRole("region", { name: "Properties" });
  const attachments = card.getByRole("button", { name: "Attach file" });
  await expect(title).toHaveValue("Audit");
  await expect(card.getByText("Description", { exact: true })).toBeVisible();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(body).toHaveCSS("min-height", "150px");
    const boxes = await Promise.all(
      [title, body, properties, attachments].map((el) => el.boundingBox()),
    );
    expect(boxes[1]?.height).toBe(150);
    for (let i = 1; i < boxes.length; i++)
      expect(boxes[i]!.y).toBeGreaterThanOrEqual(
        boxes[i - 1]!.y + boxes[i - 1]!.height,
      );
    expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true,
    );
  }
  await body.click();
  await page.keyboard.type("Intro");
  await page.keyboard.press("Enter");
  await page.keyboard.type("End");
  await body.hover();
  await expect(
    card.getByRole("button", { name: "Move block", includeHidden: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect(card.locator("input[name=description]")).toHaveValue(
    "Intro\n\nEnd",
  );
  for (let i = 0; i < 8; i++) await page.keyboard.press("Enter");
  expect((await body.boundingBox())!.height).toBeGreaterThan(150);
});
for (const method of [
  "paste",
  "drop",
  "paste in paragraph",
  "drop outside text",
])
  test("positions images on " + method, async ({ page }) => {
    const body = await openEditor(page, "Intro\n\nEnd");
    await body.getByText("Intro", { exact: true }).click();

    const name = method + ".png";
    await body.evaluate(
      async (el, { method, name }) => {
        const data = new DataTransfer();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 32;
        const png = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve),
        );
        if (!png) throw new Error("Failed to create test image");
        data.items.add(new File([png], name, { type: "image/png" }));
        const target = el.querySelector("[data-slate-string]")!;
        const rect = target.getBoundingClientRect();
        window
          .getSelection()
          ?.collapse(
            target.firstChild,
            method === "paste in paragraph" ? 2 : 5,
          );
        const opts = { bubbles: true, cancelable: true };
        if (method === "drop outside text") {
          const zone = el.closest("form")!;
          zone.dispatchEvent(
            new DragEvent("dragover", { ...opts, dataTransfer: data }),
          );
          if (!zone.hasAttribute("data-file-drop"))
            throw new Error("Missing drop feedback");
          zone.dispatchEvent(
            new DragEvent("drop", { ...opts, dataTransfer: data }),
          );
        } else if (method !== "drop")
          target.dispatchEvent(
            new ClipboardEvent("paste", { ...opts, clipboardData: data }),
          );
        else
          target.dispatchEvent(
            new DragEvent("drop", {
              ...opts,
              clientX: rect.right - 1,
              clientY: rect.top + 4,
              dataTransfer: data,
            }),
          );
      },
      { method, name },
    );
    const img = body.getByRole("img", { name });
    await expect(img).toBeVisible();
    await expect(page.locator("input[name=description]")).toHaveValue(
      method === "paste in paragraph"
        ? /^In\s+!\[.+\]\(.+\)\s+tro\s+End$/
        : method === "drop outside text"
          ? /^Intro\s+End\s+!\[.+\]\(.+\)$/
          : /^Intro\s+!\[.+\]\(.+\)\s+End$/,
    );
    await save(page).click();
    await expect(save(page)).toHaveCount(0);
    await page.reload();
    await expect(img).toBeVisible();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBe(32);
    if (method === "drop") {
      const before = await page.locator("input[name=description]").inputValue();
      const end = (await body.getByText("End", { exact: true }).boundingBox())!;
      await img.hover();
      await page.mouse.down();
      await page.mouse.move(end.x + 10, end.y + end.height - 1, { steps: 8 });
      await page.mouse.up();
      await expect(page.locator("input[name=description]")).toHaveValue(before);
    }
  });
