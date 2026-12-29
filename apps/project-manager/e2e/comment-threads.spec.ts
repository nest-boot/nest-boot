import { expect, test } from "@playwright/test";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

for (const kind of ["issue", "project"]) {
  test(`keeps replies to a third-level ${kind} comment on the same level`, async ({
    page,
  }) => {
    await signInAsE2eAdministrator(page);
    const workspace = await createWorkspaceByApi(page, "Discussion");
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
    const { resource } = await graphqlRequest<{ resource: { id: string } }>(
      page.request,
      kind === "issue"
        ? 'mutation ($status: ID!) { resource: issueCreate(input: {title:"Planning",statusId:$status}) { id } }'
        : 'mutation { resource: projectCreate(input:{name:"Planning"}) { id } }',
      { status: selectedWorkspace.issueStatuses.edges[0].node.id },
      headers,
    );
    await page.goto(`/workspaces/${workspace.slug}/${kind}s/${resource.id}`);
    const composer = page.getByLabel("Comment", { exact: true });
    const post = page.getByRole("button", { name: "Post comment" });
    await expect(post).toBeDisabled();
    await composer.fill("   ");
    await expect(post).toBeDisabled();
    await composer.fill("First post");
    await composer.press("Enter");
    await expect(composer).toHaveValue("First post\n");
    await composer.press("Control+Enter");
    await expect(composer).toHaveValue("");
    await expect(page.getByText("Just now", { exact: true })).toBeVisible();
    for (const body of ["Second post", "Third post", "Fourth post"]) {
      await page
        .getByRole("button", { name: "Reply", exact: true })
        .last()
        .click();
      await page.getByLabel("Reply text").fill(body);
      await page.getByRole("button", { name: "Post reply" }).click();
      await expect(page.getByLabel("Reply text")).toHaveCount(0);
      await expect(page.getByText(body, { exact: true })).toBeVisible();
    }
    await page
      .getByRole("button", { name: "Reply", exact: true })
      .first()
      .click();
    await page.getByLabel("Reply text").fill("Another direct reply");
    await page.getByRole("button", { name: "Post reply" }).click();
    await expect(page.getByLabel("Reply text")).toHaveCount(0);
    await expect(
      page.getByText("Another direct reply", { exact: true }),
    ).toBeVisible();
    const requests: Array<string> = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/graphql") && request.method() === "POST")
        requests.push(request.postDataJSON().operationName);
    });
    await page.reload();
    for (const text of ["Second post", "Third post"]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(
      page.getByRole("button", { name: /^(Show|Hide) replies$/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Load more replies" }),
    ).toHaveCount(0);
    expect(requests).not.toContain(
      kind === "issue" ? "IssueCommentReplies" : "ProjectCommentReplies",
    );
    const last = page.getByText("Fourth post", { exact: true });
    await expect(last).toBeVisible();
    await expect(page.locator("li li li li").filter({ has: last })).toHaveCount(
      0,
    );
    await expect(page.locator("li li li").filter({ has: last })).toHaveCount(1);
  });
}

test("previews, removes and posts a comment image without exposing Markdown in the draft", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Comment images");
  const { projectCreate } = await graphqlRequest<{
    projectCreate: { id: string };
  }>(
    page.request,
    'mutation { projectCreate(input:{name:"Review"}) { id } }',
    {},
    { "x-workspace": workspace.slug },
  );
  await page.goto(`/workspaces/${workspace.slug}/projects/${projectCreate.id}`);
  const editor = page.getByRole("textbox", { name: "Comment", exact: true });
  const form = page.locator("form").filter({ has: editor });
  const send = form.getByRole("button", { name: "Post comment" });
  const image = {
    name: "review.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  const attach = async () => {
    const chooser = page.waitForEvent("filechooser");
    await form.getByRole("button", { name: "Insert image" }).click();
    await (await chooser).setFiles(image);
    await expect(form.getByRole("img", { name: image.name })).toBeVisible();
    await expect(send).toBeEnabled();
  };
  await attach();
  await form.getByRole("button", { name: "Remove image review.png" }).click();
  await expect(send).toBeDisabled();
  await editor.fill("Please review.");
  await attach();
  await expect(editor).toHaveValue("Please review.");
  await send.click();
  await expect(page.getByRole("link", { name: image.name })).toBeVisible();
  await page.reload();
  const embedded = page.getByRole("img", { name: image.name });
  await expect(embedded).toBeVisible();
  await expect
    .poll(() => embedded.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1);
});

test("prepends older replies without losing recent replies or the comment draft", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Reply pagination");
  const headers = { "x-workspace": workspace.slug };
  const { projectCreate } = await graphqlRequest<{
    projectCreate: { id: string };
  }>(
    page.request,
    'mutation { projectCreate(input: {name: "Planning"}) { id } }',
    {},
    headers,
  );
  const post = async (body: string, parentId?: string) => {
    const { projectCommentCreate } = await graphqlRequest<{
      projectCommentCreate: { id: string };
    }>(
      page.request,
      "mutation ($id: ID!, $parentId: ID, $body: String!) { projectCommentCreate(input:{projectId:$id,parentId:$parentId,body:$body}) { id } }",
      { id: projectCreate.id, parentId, body },
      headers,
    );
    return projectCommentCreate.id;
  };
  const parent = await post("Question");
  for (let i = 1; i <= 6; i++) await post("Answer " + i, parent);
  await page.goto(`/workspaces/${workspace.slug}/projects/${projectCreate.id}`);
  const draft = page.getByLabel("Comment", { exact: true });
  await draft.fill("Keep my draft");
  const more = page.getByRole("button", { name: "Load more replies" });
  await expect(more).toBeVisible();
  const answers = page.locator("li p").filter({ hasText: /^Answer/ });
  const latest = ["Answer 2", "Answer 3", "Answer 4", "Answer 5", "Answer 6"];
  await expect(answers).toHaveText(latest);
  await more.click();
  await expect(answers).toHaveText(["Answer 1", ...latest]);
  await expect(more).toHaveCount(0);
  await expect(draft).toHaveValue("Keep my draft");
  await page
    .getByRole("button", { name: "Reply", exact: true })
    .first()
    .click();
  await page.getByLabel("Reply text").fill("Answer 7");
  await page.getByRole("button", { name: "Post reply" }).click();
  await expect(answers).toHaveText(["Answer 1", ...latest, "Answer 7"]);
  await expect(draft).toHaveValue("Keep my draft");
});
