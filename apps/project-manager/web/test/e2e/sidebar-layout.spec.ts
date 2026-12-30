import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";
import { uniqueSeed } from "./utils/unique";

test("user, admin and workspace layouts keep account actions in a collapsible full-height sidebar", async ({
  page,
}, testInfo) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(
    page,
    uniqueSeed("sidebar-layout"),
  );
  const workspaceMenuRequests: Array<string> = [];
  page.on("request", (request) => {
    if (request.postData()?.includes("getWorkspacesFromWorkspaceSwitcher")) {
      workspaceMenuRequests.push(request.url());
    }
  });
  for (const path of [
    "/user/profile",
    "/admin",
    `/workspaces/${workspace.slug}/settings`,
  ]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("font-family", /sans-serif/);
    await expect(page.getByRole("banner")).toHaveCount(0);
    const sidebar = page.locator('[data-slot="sidebar"]');
    const header = sidebar.locator('[data-slot="layout-sidebar-header"]');
    const logo = header.locator('[data-slot="layout-sidebar-logo"]');
    const title = header.getByRole("link", { name: "Nest Boot", exact: true });
    const trigger = header.locator('[data-slot="layout-sidebar-trigger"]');
    const toolbar = page.locator('[data-slot="layout-toolbar"]');
    const assistant = page
      .getByRole("main")
      .getByRole("button", { name: "Workspace assistant", exact: true });
    const workspacePage = path.startsWith("/workspaces/");
    await expect(
      page.locator('[data-slot="layout-mobile-navigation"]'),
    ).toBeHidden();
    if (workspacePage) {
      await expect(toolbar).toBeVisible();
      await expect(assistant).toBeDisabled();
      expect(await assistant.boundingBox()).toEqual({
        x: 1220,
        y: 740,
        width: 44,
        height: 44,
      });
    } else {
      await expect(toolbar).toHaveCount(0);
    }
    await expect(trigger.locator("svg.lucide-panel-left")).toBeVisible();
    await expect(logo).toBeVisible();
    await expect(title).toBeVisible();
    const footer = sidebar.locator('[data-slot="sidebar-footer"]');
    const account = footer.getByRole("button", {
      name: /^(Account:|Workspace and account:)/,
    });
    await expect(account).toBeInViewport();
    await expect
      .poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().height))
      .toBe(800);
    const expandedWidth = await sidebar.evaluate(
      (el) => el.getBoundingClientRect().width,
    );
    await page
      .getByRole("button", { name: "Collapse navigation", exact: true })
      .click();
    await expect
      .poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width))
      .toBeLessThan(expandedWidth);
    await page.getByRole("main").hover();
    await expect(logo).toBeVisible();
    await expect(title).toBeHidden();
    if (workspacePage) await expect(assistant).toBeInViewport();
    await expect(trigger).toHaveCSS("opacity", "0");
    if (path === "/user/profile")
      await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("collapsed-sidebar.png"),
      });
    await header.hover();
    await expect(logo).toBeHidden();
    await expect(trigger).toHaveCSS("opacity", "1");
    await account.click();
    await expect(
      page.getByRole("menuitem", { name: /^Open personal overview:/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Manage workspaces", exact: true }),
    ).toBeVisible();
    if (workspacePage) {
      await expect(
        page.getByText("Recent workspaces", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("menuitemradio", { name: workspace.name, exact: true }),
      ).toBeVisible();
    } else {
      await expect(
        page.getByText("Recent workspaces", { exact: true }),
      ).toHaveCount(0);
      await expect(page.getByRole("menuitemradio")).toHaveCount(0);
      expect(workspaceMenuRequests).toHaveLength(0);
    }
    await page.keyboard.press("Escape");
    await page.getByRole("main").hover();
    await page
      .getByRole("link", { name: "Skip to content", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    await expect(
      header.getByRole("button", { name: "Expand navigation", exact: true }),
    ).toBeFocused();
    await expect(trigger).toHaveCSS("opacity", "1");
    await page.keyboard.press("Enter");
    await expect
      .poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().width))
      .toBe(expandedWidth);
    if (path === "/user/profile")
      await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("desktop-profile.png"),
      });

    await page.setViewportSize({ width: 382, height: 580 });
    const navigation = page.getByRole("button", {
      name: "Toggle navigation",
      exact: true,
    });
    await expect(navigation).toBeInViewport();
    const menuIcon = navigation.locator("svg.lucide-menu");
    await expect(menuIcon).toHaveCSS("width", "20px");
    await expect(menuIcon).toHaveCSS("height", "20px");
    const viewport = page.locator('[data-slot="layout-content-viewport"]');
    const bounds = await viewport.boundingBox();
    const button = await navigation.boundingBox();
    expect(bounds!.y).toBe(0);
    expect(button).toEqual({ x: 16, y: 520, width: 44, height: 44 });
    if (workspacePage) {
      await expect(assistant).toBeDisabled();
      const botIcon = assistant.locator("svg.lucide-bot");
      await expect(botIcon).toHaveCSS("width", "20px");
      await expect(botIcon).toHaveCSS("height", "20px");
      expect(await assistant.boundingBox()).toEqual({
        x: 322,
        y: 520,
        width: 44,
        height: 44,
      });
      await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await expect
        .poll(() => viewport.evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
      const last = page.getByRole("main").getByRole("listitem").last();
      await expect
        .poll(async () => {
          const box = await last.boundingBox();
          return box!.y + box!.height;
        })
        .toBeLessThanOrEqual(button!.y);
      expect(await navigation.boundingBox()).toEqual(button);
      expect((await assistant.boundingBox())!.y).toBe(button!.y);
    } else {
      await expect(assistant).toHaveCount(0);
    }
    await navigation.click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole("link", { name: "Nest Boot", exact: true }),
    ).toBeVisible();
    await expect(
      drawer.locator('[data-slot="layout-sidebar-trigger"]'),
    ).toHaveCount(0);
    await drawer
      .getByRole("button", { name: /^(Account:|Workspace and account:)/ })
      .click();
    await expect(
      page.getByRole("menuitem", { name: /^Open personal overview:/ }),
    ).toBeVisible();
    if (path === "/user/profile")
      await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("mobile-account.png"),
      });
    await page
      .getByRole("menuitem", { name: /^Open personal overview:/ })
      .click();
    await expect(page).toHaveURL(/\/user$/);
    await expect(drawer).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  }
});

test("account and API key lists use a responsive list in one page layout on mobile", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, uniqueSeed("list-layout"));
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    "/admin/users",
    "/admin/system-accounts",
    "/admin/api-keys",
    "/user/api-keys",
    `/workspaces/${workspace.slug}/settings/api-keys`,
  ]) {
    await test.step(path, async () => {
      await page.goto(path);
      const layout = page
        .getByRole("main")
        .locator('[data-slot="page-layout"]');
      await expect(layout).toHaveCount(1);
      const section = layout.locator('[data-slot="page-layout-section"]');
      await expect(
        section.locator('[data-slot="data-table-list"]'),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
    });
  }
});

test("wide lists fill the workspace while settings and ordinary pages stay centered", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, uniqueSeed("page-width"));
  const base = `/workspaces/${workspace.slug}`;
  await page.setViewportSize({ width: 1600, height: 1000 });

  const content = page.getByRole("main").locator('[data-slot="page"]');
  for (const [path, width] of [
    [`${base}/issues`, "full"],
    [`${base}/projects`, "full"],
    [`${base}/cycles`, "full"],
    [`${base}/triage`, "full"],
    [`${base}/settings/members`, "full"],
    [`${base}/files`, "full"],
    [`${base}/settings/api-keys`, "full"],
    ["/admin/users", "full"],
    ["/admin/api-keys", "full"],
    ["/user/api-keys", "full"],
    [`${base}/settings`, 672],
    [`${base}/settings/issue-statuses`, 672],
    [`${base}/settings/project-statuses`, 672],
    [`${base}/settings/issue-labels`, "full"],
    [`${base}/settings/project-labels`, "full"],
  ] as const) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(content.locator('[data-slot="page-layout"]')).toBeVisible();
      const main = await page.getByRole("main").boundingBox();
      const bounds = await content.boundingBox();
      expect(bounds!.width).toBe(width === "full" ? main!.width - 32 : width);
      expect(bounds!.x - main!.x).toBe((main!.width - bounds!.width) / 2);
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(content).toHaveCSS("width", "358px");
});

test("mobile page header stays pinned and shows its divider only while scrolled", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Studio");
  await page.setViewportSize({ width: 390, height: 650 });
  await page.goto(`/workspaces/${workspace.slug}/settings/general`);
  const main = page.getByRole("main");
  const header = main.locator('[data-slot="page-header"]');
  const viewport = main.locator('[data-slot="layout-content-viewport"]');
  await expect(main.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(header).toHaveCSS("box-shadow", "none");
  const initial = await header.boundingBox();
  expect(initial).toEqual({ x: 0, y: 0, width: 390, height: 64 });
  for (const y of [100, 10000]) {
    await viewport.evaluate((el, offset) => (el.scrollTop = offset), y);
    await expect(header).not.toHaveCSS("box-shadow", "none");
    expect(await header.boundingBox()).toEqual(initial);
  }
  await viewport.evaluate((el) => (el.scrollTop = 0));
  await expect(header).toHaveCSS("box-shadow", "none");
});
