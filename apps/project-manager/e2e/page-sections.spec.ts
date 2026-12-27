import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import type { Locator } from "@playwright/test";

test("workspace sections follow the available content width and retain reading order", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Split views");
  const base = `/workspaces/${workspace.slug}`;
  const headers = { "x-workspace": workspace.slug };
  const { selectedWorkspace } = await graphqlRequest<{
    selectedWorkspace: {
      issueStatuses: { edges: Array<{ node: { id: string } }> };
    };
  }>(
    page.request,
    "query { selectedWorkspace { issueStatuses(first:1) { edges { node { id } } } } }",
    {},
    headers,
  );
  const { projectCreate, issueCreate } = await graphqlRequest<{
    projectCreate: { id: string };
    issueCreate: { id: string };
  }>(
    page.request,
    `mutation ($status:ID!) {
      projectCreate(input:{name:"Relaunch", description:"Project brief"}) { id }
      issueCreate(input:{title:"Publish release",description:"Issue brief",priority:0,statusId:$status}) { id }
    }`,
    { status: selectedWorkspace.issueStatuses.edges[0].node.id },
    headers,
  );
  const main = page.getByRole("main");
  const grid = main.locator('[data-slot="page-layout"]');
  const sections = grid.locator(':scope > [data-slot="page-layout-section"]');

  async function checkColumns(left: Locator, right: Locator, ratio: number) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(grid).toHaveCount(1);
    await expect(left).toBeVisible();
    await expect(right).toBeVisible();
    const cards = main.locator('[data-slot="card"]');
    await expect(left.locator('[data-slot="card"]').first()).toBeVisible();
    await expect(right.locator('[data-slot="card"]').first()).toBeVisible();
    await expect(cards.locator('[data-slot="card"]')).toHaveCount(0);
    if (ratio === 2) {
      await expect(cards.getByText(/^(Issue|Project) brief$/)).toBeVisible();
      await expect(
        cards.getByRole("heading", { name: "Comments" }),
      ).toBeVisible();
      await expect(
        cards.getByRole("heading", { name: "Properties" }),
      ).toBeVisible();
    }
    // Measure both columns in the same frame while the header resizes.
    const [start, end] = await left
      .or(right)
      .evaluateAll((columns) =>
        columns.map((column) => column.getBoundingClientRect().toJSON()),
      );
    expect(start.y).toBe(end.y);
    expect(start.x + start.width).toBeLessThan(end.x);
    const gap = end.x - start.x - start.width;
    if (ratio === 0) expect(start.width).toBe(320);
    else expect((start.width + gap) / (end.width + gap)).toBeCloseTo(ratio, 2);
    // With an open sidebar a 1024px desktop also has less than 48rem of page content.
    for (const width of [1024, 390]) {
      await page.setViewportSize({ width, height: 844 });
      if (ratio === 2) {
        const properties = main.getByRole("heading", { name: "Properties" });
        await expect(properties).toBeInViewport();
        const content = main.getByText(/^(Issue|Project) brief$/);
        expect((await properties.boundingBox())!.y).toBeLessThan(
          (await content.boundingBox())!.y,
        );
        // A stacked section uses display: contents. Only the grid should add a gap.
        const propertiesCard = cards.filter({
          has: page.getByRole("heading", { name: "Properties" }),
        });
        const descriptionCard = cards.filter({
          hasText: /^(Issue|Project) brief$/,
        });
        const box = (await propertiesCard.boundingBox())!;
        expect(
          (await descriptionCard.boundingBox())!.y - box.y - box.height,
        ).toBeCloseTo(gap, 0);
        const comments = main.getByRole("heading", { name: "Comments" });
        expect((await comments.boundingBox())!.y).toBeGreaterThan(
          (await content.boundingBox())!.y,
        );
        if (await main.getByText("Relations", { exact: true }).count())
          expect((await comments.boundingBox())!.y).toBeGreaterThan(
            (await main.getByText("Relations", { exact: true }).boundingBox())!
              .y,
          );
      } else {
        const top = (await sections.first().boundingBox())!;
        const bottom = (await sections.nth(1).boundingBox())!;
        expect(bottom.y).toBeGreaterThanOrEqual(top.y + top.height);
        expect(bottom.width).toBe(top.width);
      }
    }
    expect(
      await main
        .locator('[data-slot="layout-content-viewport"]')
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }

  await page.goto(`${base}/issues/${issueCreate.id}`);
  await expect(main.getByText("Issue brief")).toBeVisible();
  await expect(sections).toHaveCount(2);
  await checkColumns(
    sections.filter({ hasText: "Issue brief" }),
    sections.filter({ hasText: "Assignee" }),
    2,
  );
  await expect(sections.first()).toContainText("Comments");
  await expect(sections.last()).toContainText("Relations");
  await expect(sections.last()).toContainText("Urgent");

  await page.goto(`${base}/projects/${projectCreate.id}`);
  await expect(main.getByText("Project brief")).toBeVisible();
  await checkColumns(
    sections.filter({ hasText: "Project brief" }),
    sections.filter({ hasText: "Priority" }),
    2,
  );
  await expect(
    sections.first().locator('[data-slot="data-table-list"]'),
  ).toBeVisible();

  await page.goto(base);
  await checkColumns(
    sections.filter({ hasText: "View projects" }),
    sections.filter({ hasText: "View issues" }),
    1,
  );
  await expect(sections.first()).toContainText("0 projects");
  await expect(sections.nth(1)).toContainText("1 issue");

  await page.goto(`${base}/cycles`);
  await page.getByRole("button", { name: "Enable cycles" }).click();
  await checkColumns(
    sections.filter({
      has: page.getByRole("button", { name: /Cycle 1 Current/ }),
    }),
    sections.filter({ hasText: "Manage issues" }),
    0,
  );

  await page.goto(`${base}/agent`);
  await checkColumns(
    sections.filter({
      has: page.getByRole("navigation", { name: "Conversations" }),
    }),
    sections.last(),
    0.5,
  );
});

test("personal and admin shortcuts share one row and stack on phones", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  for (const path of ["/user", "/admin"]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const sections = page
      .getByRole("main")
      .locator('[data-slot="page-layout"] > [data-slot="page-layout-section"]');
    await expect(sections).toHaveCount(path === "/user" ? 4 : 3);
    const cards = await sections.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect()),
    );
    expect(cards[0].y).toBe(cards[2].y);
    expect(cards[0].width).toBeCloseTo(cards[2].width, 1);
    if (path === "/user")
      expect(cards[3].width).toBeCloseTo(cards[2].right - cards[0].left, 1);
    await page.setViewportSize({ width: 390, height: 844 });
    const stacked = await sections.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect()),
    );
    for (const [index, card] of stacked.entries()) {
      expect(card.width).toBe(stacked[0].width);
      if (index > 0)
        expect(card.top).toBeGreaterThan(stacked[index - 1].bottom);
    }
  }
});
