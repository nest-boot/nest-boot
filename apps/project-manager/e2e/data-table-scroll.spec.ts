import { expect, test } from "@playwright/test";
import { graphqlRequest } from "./utils/graphql.js";
import { registerUser, signInAsE2eAdministrator } from "./utils/auth.js";
import { uniqueSeed } from "./utils/unique.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import type { Page } from "@playwright/test";

async function expectListFooter(page: Page, countLabel: string) {
  const footer = page
    .locator('[data-slot="data-table-footer"]')
    .filter({ hasText: countLabel });
  const buttons = footer.getByRole("button");
  await expect(buttons).toHaveCount(2);
  const total = (await footer
    .getByText(countLabel, { exact: true })
    .boundingBox())!;
  const previous = (await buttons.first().boundingBox())!;
  expect(total.x + total.width).toBeLessThan(previous.x);
  expect(total.y + total.height / 2).toBeCloseTo(
    previous.y + previous.height / 2,
    0,
  );
  expect(await footer.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  return footer;
}

test("mobile lists keep pagination visible and desktop tables scroll within narrow containers", async ({
  page,
}) => {
  const seed = uniqueSeed("table-scroll");
  await registerUser(page, {
    email: `${seed}@example.com`,
    name: "Table scroll owner",
  });
  await page.setViewportSize({ width: 390, height: 800 });

  const area = page
    .locator('[data-slot="scroll-area"]')
    .filter({ has: page.getByRole("table") });
  const viewport = area.locator('[data-slot="scroll-area-viewport"]');
  const next = page.getByRole("button", { name: "Next page", exact: true });
  const scrollbar = area.locator(
    '[data-slot="scroll-area-scrollbar"][data-orientation="horizontal"]',
  );

  const scrollTable = async () => {
    await expect
      .poll(() => viewport.evaluate((el) => el.scrollWidth > el.clientWidth))
      .toBe(true);
    await expect(area.locator('[data-slot="table-container"]')).toHaveCSS(
      "overflow-x",
      "visible",
    );
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    const nextX = (await next.boundingBox())!.x;
    await viewport.hover();
    await expect(scrollbar).toBeVisible();
    const thumb = scrollbar.locator('[data-slot="scroll-area-thumb"]');
    const box = (await thumb.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
    await expect
      .poll(() => viewport.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(0);
    expect((await next.boundingBox())!.x).toBeCloseTo(nextX, 0);
    expect(
      await viewport.evaluate(
        (el) => el.querySelector('button[aria-label="Next page"]') === null,
      ),
    ).toBe(true);
    expect(
      await area
        .locator('[data-slot="table-container"]')
        .evaluate((el) => el.scrollLeft),
    ).toBe(0);
    // Pinned cells must not intercept pointer events on either end of the track.
    expect(
      await scrollbar.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return [rect.left + 3, rect.right - 3].every((x) =>
          el.contains(document.elementFromPoint(x, rect.top + rect.height / 2)),
        );
      }),
    ).toBe(true);
  };

  await expect(page.getByText("No items found", { exact: true })).toBeVisible();
  const list = page.locator('[data-slot="data-table-list"]');
  await expect(list).toBeVisible();
  await expect(next).toBeInViewport();
  const workspace = await createWorkspaceByApi(page, seed);
  await page.reload();
  await expect(
    page.getByRole("link", { name: seed, exact: true }),
  ).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(next).toBeInViewport();

  await page.goto(`/workspaces/${workspace.slug}/settings/members`);
  const member = list
    .getByRole("listitem")
    .filter({ hasText: "Table scroll owner" });
  const fields = member.locator('[data-list-slot="field"]');
  await expect(fields.filter({ hasText: "Type" })).toContainText("User");
  await expect(fields.filter({ hasText: "Status" })).toContainText("Active");

  await page.setViewportSize({ width: 800, height: 800 });
  await expect(
    page.getByRole("button", { name: "Open row actions", exact: true }),
  ).toHaveCount(0);
  await scrollTable();
  await page
    .getByRole("cell", { name: "Table scroll owner", exact: false })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/workspaces/${workspace.slug}/settings/members/[^/]+$`),
  );
});

test("keeps counts on pagination, edits columns locally and refreshes after archiving", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Count and pagination");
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
  for (const name of ["First", "Second"]) {
    await graphqlRequest(
      page.request,
      `mutation ($project: ProjectCreateInput!, $issue: IssueCreateInput!) {
        projectCreate(input: $project) { id }
        issueCreate(input: $issue) { id }
      }`,
      {
        project: { name: `${name} project` },
        issue: {
          title: `${name} issue`,
          statusId: selectedWorkspace.issueStatuses.edges[0].node.id,
          priority: 0,
        },
      },
      headers,
    );
  }
  const operations: Array<{ name: string; after?: string }> = [];
  await page.route("**/api/graphql", async (route) => {
    const request = route.request().postDataJSON();
    operations.push({
      name: request.operationName,
      after: request.variables?.after,
    });
    if (
      ["WorkspaceIssueList", "WorkspaceProjects"].includes(
        request.operationName,
      )
    ) {
      // Exercise real pagination without creating thirty extra records per list.
      await route.continue({
        postData: JSON.stringify({
          ...request,
          variables: { ...request.variables, first: 1 },
        }),
      });
    } else {
      await route.continue();
    }
  });
  for (const [resource, list, count] of [
    ["issues", "WorkspaceIssueList", "WorkspaceIssueCount"],
    ["projects", "WorkspaceProjects", "WorkspaceProjectCount"],
  ] as const) {
    await page.goto(`/workspaces/${workspace.slug}/${resource}`);
    const total = page.getByText(`2 ${resource}`, { exact: true });
    await expect(total).toBeVisible();
    expect(operations.filter(({ name }) => name === count)).toHaveLength(1);
    const footer = await expectListFooter(page, `2 ${resource}`);
    await expect(footer).toHaveCSS("border-top-width", "0px");
    const table = (await page.getByRole("table").boundingBox())!;
    expect((await footer.boundingBox())!.y).toBeCloseTo(
      table.y + table.height,
      0,
    );
    await footer.getByRole("button", { name: "Next page" }).click();
    const previous = footer.getByRole("button", { name: "Previous page" });
    await expect(previous).toBeEnabled();
    await expect(total).toBeVisible();
    // A purely visual edit must keep page two and both query results.
    await page.getByRole("button", { name: "Display options" }).click();
    await page.getByRole("tab", { name: "Columns" }).click();
    const status = page.getByRole("checkbox", { name: "Status" });
    await status.click();
    await expect(status).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Reset view" }),
    ).toBeVisible();
    await expect(previous).toBeEnabled();
    expect(operations.filter(({ name }) => name === list)).toEqual([
      { name: list, after: null },
      { name: list, after: expect.any(String) },
    ]);
    expect(operations.filter(({ name }) => name === count)).toHaveLength(1);
  }

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  for (const [resource, countLabel] of [
    ["issues", "2 个任务"],
    ["projects", "2 个项目"],
  ]) {
    await page.goto(`/workspaces/${workspace.slug}/${resource}`);
    await expect(page.getByText(countLabel, { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 320 });
    await expect(page.locator('[data-slot="data-table-list"]')).toBeVisible();
    const viewport = page.locator('[data-slot="layout-content-viewport"]');
    await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
    expect(await viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    const footer = await expectListFooter(page, countLabel);
    const box = (await footer.boundingBox())!;
    const toolbar = page.locator('[data-slot="layout-toolbar"]');
    expect(box.y + box.height).toBeLessThanOrEqual(
      (await toolbar.boundingBox())!.y,
    );
    await footer.getByRole("button", { name: "下一页" }).click();
    await expect(footer.getByRole("button", { name: "上一页" })).toBeEnabled();
    if (resource === "projects") {
      await expect(
        page.getByText("Second project", { exact: true }),
      ).toBeVisible();
      const listRequests = () =>
        operations.filter(({ name }) => name === "WorkspaceProjects");
      const before = listRequests().length;
      await page.getByRole("button", { name: "打开行操作" }).click();
      await page.getByRole("menuitem", { name: "归档", exact: true }).click();
      await expect(page.getByText("1 个项目", { exact: true })).toBeVisible();
      await expect(
        page.getByText("First project", { exact: true }),
      ).toBeVisible();
      expect(listRequests().slice(before)).toEqual([
        { name: "WorkspaceProjects", after: null },
      ]);
    }
  }
});

test("retries just the project summary and keeps the empty table visible", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Summary retry");
  let pages = 0;
  let counts = 0;
  await page.route("**/api/graphql", async (route) => {
    const { operationName } = route.request().postDataJSON();
    if (operationName === "WorkspaceProjects") pages++;
    if (operationName === "WorkspaceProjectCount" && ++counts === 1)
      return route.fulfill({ json: { errors: [{ message: "Count failed" }] } });
    return route.continue();
  });
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  const footer = page.locator('[data-slot="data-table-footer"]');
  await expect(page.getByRole("table")).toBeVisible();
  await expect(footer.getByRole("alert")).toBeVisible();
  await footer.getByRole("button", { name: "Retry" }).click();
  await expect(footer).toHaveText("0 projects");
  await expect(footer.getByRole("button")).toHaveCount(0);
  expect(counts).toBe(2);
  expect(pages).toBe(1);
});
