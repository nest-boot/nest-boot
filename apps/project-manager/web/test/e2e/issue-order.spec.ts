import { expect, test } from "@playwright/test";
import { sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("keeps issue sorting and row actions without reorder controls", async ({
  page,
}) => {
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
      members: { edges: Array<{ node: { id: string } }> };
    };
  }>(
    page.request,
    "query { selectedWorkspace { issueStatuses(first: 1) { edges { node { id } } } members(first: 1) { edges { node { id } } } } }",
    {},
    headers,
  );
  const statusId = selectedWorkspace.issueStatuses.edges[0].node.id;
  const memberId = selectedWorkspace.members.edges[0].node.id;
  for (const title of [
    "First task",
    "Second task with a long title that wraps on mobile",
    "Third task",
  ]) {
    await graphqlRequest(
      page.request,
      "mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }",
      {
        input: {
          title,
          statusId,
          priority: 0,
          assigneeId: title === "Third task" ? memberId : null,
        },
      },
      headers,
    );
  }
  const url = `/workspaces/${workspace.slug}/issues`;
  await page.goto(url);
  const rows = page.getByRole("row").filter({
    has: page.getByRole("link", { name: /^(First|Second|Third) task\b/ }),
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
  const footer = page.locator("footer").filter({ hasText: "3 issues" });
  await expect(footer).toBeVisible();
  await expect(footer.getByRole("button")).toHaveCount(0);
  const actions = items
    .first()
    .getByRole("button", { name: "Open row actions" });
  await expect(actions).toBeInViewport();
  const status = items
    .first()
    .locator('[data-list-slot="field"]')
    .filter({ has: page.getByText("Status", { exact: true }) });
  await expect(status).toBeInViewport();
  const titleBox = (await items
    .first()
    .getByRole("link", { name: "Third task" })
    .boundingBox())!;
  const menuBox = (await actions.boundingBox())!;
  const statusBox = (await status.boundingBox())!;
  expect(menuBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
  expect(menuBox.y + menuBox.height / 2).toBeCloseTo(
    titleBox.y + titleBox.height / 2,
    0,
  );
  expect(statusBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
  expect(statusBox.x + statusBox.width).toBeGreaterThan(
    menuBox.x + menuBox.width / 2,
  );
  await expect(
    items.first().getByText("Assignee", { exact: true }),
  ).toBeVisible();
  await expect(
    items.nth(1).getByText("Assignee", { exact: true }),
  ).toBeHidden();
  expect(
    await items.first().evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await actions.click();
  await expect(
    page.getByRole("menuitem", { name: "Edit", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await sortList(page, "Issue number", "Ascending");
  await expect(rows).toHaveText([/First task/, /Second task/, /Third task/]);
  await page.reload();
  await expect(rows).toHaveText([/First task/, /Second task/, /Third task/]);
  await sortList(page, "Manual order");
  await expect(rows).toHaveCount(3);
  await expect(page.getByTitle("Drag to reorder")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Move #/ })).toHaveCount(0);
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
  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(url);
  await expect(rows).toHaveText([/Third task/, /Second task/, /First task/]);
  await page.getByRole("button", { name: "显示选项", exact: true }).click();
  await page.getByRole("radio", { name: "手动排序" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/POSITION/);
  await page.setViewportSize({ width: 320, height: 720 });
  const longItem = items.filter({ hasText: "Second task" });
  const heading = longItem.locator('[data-list-slot="title"]');
  await expect(heading.getByRole("link")).toBeVisible();
  await expect(items.getByTitle("拖动排序")).toHaveCount(0);
  await expect(
    items.getByRole("button", { name: /^(上移|下移) #/ }),
  ).toHaveCount(0);
  const more = longItem.getByRole("button", { name: "打开行操作" });
  const linkBox = (await heading.getByRole("link").boundingBox())!;
  const moreBox = (await more.boundingBox())!;
  expect(moreBox.x).toBeGreaterThanOrEqual(linkBox.x + linkBox.width);
  expect(moreBox.y + moreBox.height / 2).toBeLessThan(
    linkBox.y + linkBox.height,
  );
  expect(
    await longItem.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await more.click();
  await page.getByRole("menuitem", { name: "编辑", exact: true }).click();
  await expect(page.getByLabel("标题", { exact: true })).toHaveValue(
    "Second task with a long title that wraps on mobile",
  );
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
  await page.getByRole("button", { name: "显示选项", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "故事点", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("radio", { name: "截止日期", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "更多操作", exact: true }).click();
  await page.getByRole("menuitem", { name: "创建", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "新建任务" });
  await dialog.getByRole("button", { name: "截止日期", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "将截止日期设为今天" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const estimate = dialog.getByRole("combobox", {
    name: "故事点",
    exact: true,
  });
  await expect(estimate).toHaveText("故事点");
  await estimate.click();
  await expect(
    page.getByRole("option", { name: "未估算", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("option", { name: "3 点", exact: true }),
  ).toBeVisible();
  await page.getByRole("option", { name: "0 点", exact: true }).click();
  await expect(estimate).toHaveText(/0 点/);
  await expect(dialog.locator('input[type="file"]:visible')).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "添加附件" })).toBeVisible();
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await page.getByRole("button", { name: "切换导航" }).click();
  await expect(
    page.getByRole("link", { name: "标签", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "标签", exact: true }),
  ).toBeVisible();
});
