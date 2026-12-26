import { expect, test } from "@playwright/test";
import { sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("reorders issues by dragging or using row controls", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue order workspace");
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
  const statusId = selectedWorkspace.issueStatuses.edges[0].node.id;
  for (const title of ["First task", "Second task", "Third task"]) {
    await graphqlRequest(
      page.request,
      "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
      { input: { title, statusId, priority: 0 } },
      headers,
    );
  }
  const url = `/workspaces/${workspace.slug}/issues`;
  await page.goto(url);
  const rows = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: /^(First|Second|Third) task$/ }),
  });
  await expect(page.locator('[data-slot="page-primary-action"]')).toHaveText(
    "New issue",
  );
  await expect(rows).toHaveText([/Third task/, /Second task/, /First task/]);
  await sortList(page, "Issue number", "Ascending");
  await expect(rows).toHaveText([/First task/, /Second task/, /Third task/]);
  await page.reload();
  await expect(rows).toHaveText([/First task/, /Second task/, /Third task/]);
  await sortList(page, "Manual order");
  const first = rows.filter({ hasText: "First task" });
  const third = rows.filter({ hasText: "Third task" });
  await first.getByTitle("Drag to reorder").dragTo(third, {
    targetPosition: { x: 30, y: 3 },
  });
  await expect(rows).toHaveText([/First task/, /Third task/, /Second task/]);
  await first.getByRole("button", { name: "Move #1 down" }).click();
  await expect(rows).toHaveText([/Third task/, /First task/, /Second task/]);

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(url);
  await expect(rows).toHaveText([/Third task/, /Second task/, /First task/]);
  await page.getByRole("button", { name: "排序", exact: true }).click();
  await page.getByRole("radio", { name: "手动排序" }).click();
  await page.keyboard.press("Escape");
  await expect(rows).toHaveText([/Third task/, /First task/, /Second task/]);
  await expect(first.getByRole("button", { name: "上移 #1" })).toBeVisible();
});
