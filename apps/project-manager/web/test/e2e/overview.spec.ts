import { expect, test } from "@playwright/test";
import {
  accountMenuButton,
  registerUserByApi,
  signInAsE2eAdministrator,
} from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { uniqueSeed } from "./utils/unique";
import {
  addWorkspaceMemberByApi,
  createWorkspaceByApi,
} from "./utils/workspace";
import type { Page } from "@playwright/test";

function sidebarOverview(page: Page) {
  return page
    .locator('[data-slot="sidebar"]')
    .getByRole("link", { name: "Overview", exact: true });
}

test("user overview keeps profile and security separate with exact navigation", async ({
  page,
}) => {
  await registerUserByApi(page.request, {
    email: `${uniqueSeed("user-overview")}@example.com`,
    name: "Overview user",
  });
  await createWorkspaceByApi(page, "Overview workspace");
  await page.goto("/user");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await expect(sidebarOverview(page)).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Edit profile", exact: true }).click();
  await expect(page).toHaveURL(/\/user\/profile$/);
  await expect(sidebarOverview(page)).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("heading", { name: "Profile", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Security", exact: true }).click();
  await expect(page).toHaveURL(/\/user\/security$/);
  await expect(sidebarOverview(page)).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/user$/);
  await expect(sidebarOverview(page)).toHaveAttribute("aria-current", "page");
});

test("admin overview is the menu destination and uses exact sidebar matching", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  await page.goto("/user");
  await accountMenuButton(page).click();
  await page
    .getByRole("menuitem", { name: "Administration", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(sidebarOverview(page)).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Manage users", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users(?:\?.*)?$/);
  await expect(sidebarOverview(page)).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("workspace overviews switch workspaces and respect read permissions", async ({
  page,
  browser,
}) => {
  const seed = uniqueSeed("workspace-overview");
  await registerUserByApi(page.request, {
    email: `${seed}@example.com`,
    name: "Overview owner",
  });
  const first = await createWorkspaceByApi(page, "First overview workspace");
  const second = await createWorkspaceByApi(page, "Second overview workspace");
  const context = await browser.newContext({ locale: "en-US" });
  const memberPage = await context.newPage();
  try {
    const email = `${seed}-member@example.com`;
    await registerUserByApi(memberPage.request, {
      email,
      name: "Overview member",
    });
    const memberId = await addWorkspaceMemberByApi(page, first.id, email);
    await graphqlRequest(
      page.request,
      `mutation ($id: ID!, $input: WorkspaceMemberPermissionsSetInput!) {
      workspaceMemberPermissionsSet(id: $id, input: $input) { id }
    }`,
      { id: memberId, input: { permissions: [] } },
      { "x-workspace": first.id },
    );
    const { selectedWorkspace } = await graphqlRequest<{
      selectedWorkspace: {
        projectStatuses: {
          edges: Array<{ node: { id: string; type: string } }>;
        };
      };
    }>(
      page.request,
      "query{selectedWorkspace{projectStatuses(first:20){edges{node{id type}}}}}",
      {},
      { "x-workspace": first.slug },
    );
    const started = selectedWorkspace.projectStatuses.edges.find(
      ({ node }) => node.type === "STARTED",
    )!.node;
    await graphqlRequest(
      page.request,
      'mutation($status:ID!) { projectCreate(input:{name:"Only in first",statusId:$status}) { id } }',
      { status: started.id },
      { "x-workspace": first.slug },
    );
    await page.goto("/user/workspaces");
    await page.getByRole("link", { name: first.name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/${first.slug}$`));
    await expect(sidebarOverview(page)).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("1 project", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(sidebarOverview(page)).not.toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.locator('[data-slot="page-pagination"]')).toHaveCount(0);
    await accountMenuButton(page).click();
    await page
      .getByRole("menuitemradio", { name: second.name, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/${second.slug}$`));
    await expect(page.getByText("0 projects", { exact: true })).toBeVisible();
    await memberPage.goto(`/workspaces/${first.slug}`);
    await expect(
      memberPage.getByRole("heading", { name: "Overview", exact: true }),
    ).toBeVisible();
    await expect(
      memberPage.getByRole("link", {
        name: /^(View API keys|Manage members)$/,
      }),
    ).toHaveCount(0);
    await expect(
      memberPage.getByRole("link", { name: /^View (issues|projects)$/ }),
    ).toHaveCount(2);
    await expect(memberPage.getByRole("alert")).toHaveCount(0);
    await memberPage
      .getByRole("link", { name: "Settings", exact: true })
      .click();
    const settings = memberPage.getByRole("main");
    await expect(
      settings.getByRole("link", { name: "Members", exact: true }),
    ).toBeVisible();
    await expect(
      settings.getByRole("link", { name: "API Keys", exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("workspace count errors preserve navigation and retry displays lower bounds", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Count retry");
  let failed = false;
  await page.route("**/api/graphql", async (route) => {
    if (
      route.request().postDataJSON().operationName !== "WorkspaceOverviewCounts"
    )
      return route.continue();
    if (!failed) {
      failed = true;
      return route.fulfill({ json: { errors: [{ message: "Offline" }] } });
    }
    return route.fulfill({
      json: {
        data: {
          currentWorkspace: { id: workspace.id, activeCycle: null },
          projectsCount: { count: 500, precision: "AT_LEAST" },
          issuesCount: { count: 0, precision: "EXACT" },
        },
      },
    });
  });
  await page.goto(`/workspaces/${workspace.slug}`);
  await expect(page.getByRole("alert")).toContainText(
    "Could not load overview",
  );
  await expect(page.getByRole("link", { name: "View issues" })).toHaveAttribute(
    "href",
    `/workspaces/${workspace.slug}/issues`,
  );
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText("At least 500 projects")).toBeVisible();
  await expect(page.getByText("0 issues", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
