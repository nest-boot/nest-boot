import { expect, test } from "@playwright/test";
import { sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("reorders issues by dragging or using row controls", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue order workspace");
  const headers = { "x-workspace": workspace.slug };
  await graphqlRequest(
    page.request,
    "mutation { workspaceSettingsUpdate(input: { issueEstimationType: FIBONACCI }) { settings { issueEstimationType } } }",
    {},
    headers,
  );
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
  const rows = page.getByRole("row").filter({
    has: page.getByRole("link", { name: /^(First|Second|Third) task$/ }),
  });
  await expect(page.locator('[data-slot="page-primary-action"]')).toHaveText(
    "Create",
  );
  await expect(rows).toHaveText([/Third task/, /Second task/, /First task/]);
  await expect(
    page.getByRole("columnheader", { name: "Status" }),
  ).toBeVisible();
  await expect(
    rows.first().getByRole("button", { name: "Open row actions" }),
  ).toBeVisible();
  await expect(page.getByTitle("Drag to reorder")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const items = page
    .getByRole("main")
    .locator('[data-slot="data-table-list"]')
    .getByRole("listitem");
  await expect(items).toHaveText([/Third task/, /Second task/, /First task/]);
  await expect(page.getByRole("columnheader")).toHaveCount(0);
  const actions = items
    .first()
    .getByRole("button", { name: "Open row actions" });
  await expect(actions).toBeInViewport();
  await expect(
    items.first().locator('[data-list-slot="inline"]'),
  ).toBeInViewport();
  await expect(
    items.first().getByText("Assignee", { exact: true }),
  ).toBeVisible();
  expect(
    await items.first().evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await actions.click();
  await expect(page.getByRole("menuitem", { name: "Edit #3" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await sortList(page, "Issue number", "Ascending");
  await expect(rows).toHaveText([/First task/, /Second task/, /Third task/]);
  await page.reload();
  await expect(rows).toHaveText([/First task/, /Second task/, /Third task/]);
  await sortList(page, "Manual order");
  const first = rows.filter({ hasText: "First task" });
  const third = rows.filter({ hasText: "Third task" });
  await expect(first.getByTitle("Drag to reorder")).toBeVisible();
  const project = page.getByRole("columnheader", {
    name: "Project",
    exact: true,
  });
  const column = await project.boundingBox();
  const actionColumn = await page
    .getByRole("columnheader")
    .last()
    .boundingBox();
  expect(column!.x + column!.width).toBeLessThanOrEqual(actionColumn!.x);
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

test("uses a Chinese file picker and consistent task terminology on narrow screens", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Chinese issue UI");
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh"));
  await page.setViewportSize({ width: 390, height: 844 });
  const path = `/workspaces/${workspace.slug}`;
  await page.goto(path + "/settings");
  await page.getByRole("link", { name: "故事点设置", exact: true }).click();
  await page.getByRole("combobox", { name: "故事点体系" }).click();
  await page.getByRole("option", { name: /斐波那契/ }).click();
  await page.getByRole("switch", { name: "允许 0 点" }).click();
  await expect(
    page.getByRole("switch", { name: "未估算的任务按 1 点计算" }),
  ).toBeChecked();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("故事点设置已保存")).toBeVisible();
  await page.goto(path + "/issues");
  await page.getByRole("button", { name: "排序", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "故事点", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("radio", { name: "截止日期", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "更多操作", exact: true }).click();
  await page.getByRole("menuitem", { name: "创建", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "将截止日期设为今天" }),
  ).toBeVisible();
  const estimate = page.getByRole("combobox", { name: "故事点", exact: true });
  await expect(estimate).toHaveText(/未估算/);
  await estimate.click();
  await expect(
    page.getByRole("option", { name: "3 点", exact: true }),
  ).toBeVisible();
  await page.getByRole("option", { name: "0 点", exact: true }).click();
  await expect(estimate).toHaveText(/0 点/);
  const field = page.locator('input[type="file"]');
  await expect(field).toBeHidden();
  await expect(page.getByRole("button", { name: "插入图片" })).toBeVisible();
  await page.getByRole("button", { name: "切换导航" }).click();
  await expect(page.getByRole("link", { name: "任务标签" })).toHaveCount(0);
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "放弃更改" })
    .click();
  await expect(page.getByRole("link", { name: "任务标签" })).toBeVisible();
});
