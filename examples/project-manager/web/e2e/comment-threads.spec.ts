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
    await page.getByLabel("Comment", { exact: true }).fill("First post");
    await page.getByRole("button", { name: "Post comment" }).click();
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
    await page.reload();
    for (const text of ["Second post", "Third post"]) {
      await page.getByRole("button", { name: "Show replies" }).click();
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    const last = page.getByText("Fourth post", { exact: true });
    await expect(last).toBeVisible();
    await expect(page.locator("li li li li").filter({ has: last })).toHaveCount(
      0,
    );
    await expect(page.locator("li li li").filter({ has: last })).toHaveCount(1);
  });
}
