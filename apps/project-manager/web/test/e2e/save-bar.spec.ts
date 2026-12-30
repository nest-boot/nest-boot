import { expect, test } from "@playwright/test";
import { chooseScheduleOption } from "./utils/cycle-settings.js";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import { issueAction } from "./utils/issue-table.js";
import { graphqlRequest } from "./utils/graphql.js";
import type { Page } from "@playwright/test";

async function workspacePath(page: Page) {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Studio");
  return "/workspaces/" + workspace.slug;
}

test("desktop save actions stay centered over the workspace while scrolling and collapsing the sidebar", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + "/settings/general");
  const main = page.getByRole("main");
  const field = main.getByLabel("Name", { exact: true });
  await expect(main.locator('[data-slot="page-description"]')).toBeVisible();
  const initial = await field.boundingBox();
  await field.fill("Changed");
  const bar = main.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toBeVisible();
  expect(await field.boundingBox()).toEqual(initial);
  await expect(bar).toHaveCSS("padding-top", "4px");
  await expect(bar).toHaveCSS("padding-bottom", "4px");
  const position = () =>
    bar.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const content = el.closest("main")!.getBoundingClientRect();
      return {
        centered:
          Math.abs(rect.left + rect.right - content.left - content.right) < 2,
        floating:
          rect.width < content.width &&
          rect.top - content.top < 20 &&
          rect.top > content.top,
      };
    });
  await expect.poll(position).toEqual({ centered: true, floating: true });
  await page
    .getByRole("button", { name: "Collapse navigation", exact: true })
    .click();
  await page.setViewportSize({ width: 1024, height: 360 });
  const viewport = main.locator('[data-slot="layout-content-viewport"]');
  await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(100);
  await expect.poll(position).toEqual({ centered: true, floating: true });
  await bar.getByRole("button", { name: "Discard" }).click();
  await expect(bar).toHaveCount(0);
});

test("mobile save actions cover the page header and leave the bottom menu usable", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.setViewportSize({ width: 390, height: 540 });
  await page.goto(base + "/settings/general");
  const main = page.getByRole("main");
  const menu = main.locator('[data-slot="layout-mobile-navigation"]');
  await expect(menu).toBeVisible();
  const viewport = main.locator('[data-slot="layout-content-viewport"]');
  const initial = await viewport.boundingBox();
  const field = main.getByLabel("Name", { exact: true });
  const menuPosition = await menu.boundingBox();
  const back = main.getByRole("link", { name: "Settings", exact: true });
  await expect(back).toBeVisible();
  const header = main.locator('[data-slot="page-header"]');
  await expect(main.locator('[data-slot="page-description"]')).toBeHidden();
  expect(await header.boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 64,
  });
  expect(await back.boundingBox()).toEqual({
    x: 16,
    y: 12,
    width: 40,
    height: 40,
  });
  const fieldPosition = await field.boundingBox();
  await field.fill("Updated");
  expect(await field.boundingBox()).toEqual(fieldPosition);
  const bar = main.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toBeVisible();
  const top = await bar.boundingBox();
  expect(top).toEqual({ x: 0, y: 0, width: 390, height: 64 });
  expect(await viewport.boundingBox()).toEqual(initial);
  await expect(back).toBeHidden();
  expect(await menu.boundingBox()).toEqual(menuPosition);
  await menu.focus();
  await expect(menu).toBeFocused();
  const discard = bar.getByRole("button", { name: "Discard" });
  const save = bar.getByRole("button", { name: "Save", exact: true });
  expect(await discard.boundingBox()).toMatchObject({
    x: 16,
    y: 12,
    height: 40,
    width: 40,
  });
  expect(await save.boundingBox()).toMatchObject({
    x: top!.width - 16 - 40,
    y: 12,
    height: 40,
    width: 40,
  });
  await expect(discard.locator("svg.lucide-x")).toBeVisible();
  await expect(save.locator("svg.lucide-check")).toBeVisible();
  await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await bar.boundingBox()).toEqual(top);
  await discard.click();
  await expect(back).toBeVisible();
  await field.fill("Saved");
  await expect(save).toBeVisible();
  await save.click();
  await expect(bar).toHaveCount(0);
  await expect(menu).toBeVisible();
  await expect(field).toHaveValue("Saved");
});

test("mobile keyboard navigation reveals the previous field below the save bar", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto(base + "/settings/general");
  const main = page.getByRole("main");
  const field = main.getByLabel("Name", { exact: true });
  await field.fill("Updated");
  const bar = main.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toBeVisible();
  const height = (await bar.boundingBox())!.height;
  await main.getByLabel("Slug", { exact: true }).focus();
  await field.evaluate((el) => {
    const viewport = el.closest('[data-slot="layout-content-viewport"]')!;
    viewport.scrollTop += el.getBoundingClientRect().top - 16;
  });
  await page.keyboard.press("Shift+Tab");
  await expect(field).toBeFocused();
  await expect
    .poll(async () => (await field.boundingBox())!.y)
    .toBeGreaterThanOrEqual(height);
});

test("a mobile save toast leaves the drawer trigger clickable", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.setViewportSize({ width: 382, height: 580 });
  await page.goto(base + "/settings/triage");
  const main = page.getByRole("main");
  await main.getByRole("combobox").first().click();
  await page.getByRole("option", { name: "Auto-apply" }).click();
  await main.getByRole("button", { name: "Save", exact: true }).click();
  const toast = page.locator('[data-slot="toast"]');
  await expect(toast).toContainText("Triage settings saved");
  const menu = main.getByRole("button", { name: "Toggle navigation" });
  const menuTop = (await menu.boundingBox())!.y;
  await expect
    .poll(async () => {
      const message = await toast.boundingBox();
      return message!.y + message!.height;
    })
    .toBeLessThan(menuTop);
  await menu.click();
  await expect(page.getByRole("dialog", { name: "Sidebar" })).toBeVisible();
});

test("settings distinguish a link from a list selection", async ({ page }) => {
  const base = await workspacePath(page);
  await page.goto(base + "/settings");
  const link = page
    .getByRole("main")
    .getByRole("link", { name: "Issue estimates" });
  await expect(link.locator("svg.lucide-chevron-right")).toBeVisible();
  await link.click();
  const scale = page.getByRole("combobox", { name: "Estimation scale" });
  await expect(scale.locator("svg.lucide-chevrons-up-down")).toBeVisible();
  await expect(scale.locator("svg.lucide-chevron-right")).toHaveCount(0);
  await scale.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
});

test("triage discards or keeps changes without writing on navigation", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(base + "/settings/triage");
  const main = page.getByRole("main");
  const bar = main.getByRole("region", { name: "Unsaved changes" });
  const select = main.getByRole("combobox", { name: "Duplicate issues" });
  await expect(select).toContainText("Suggest only");
  const choose = async () => {
    await select.click();
    await page.getByRole("option", { name: "Auto-apply" }).click();
  };
  await choose();
  await expect(bar).toBeInViewport();
  await page.setViewportSize({ width: 800, height: 500 });
  const heading = main.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Triage settings");
  await expect(heading.getByRole("button")).toHaveCount(0);
  const title = await heading.boundingBox();
  expect(title!.x + title!.width).toBeGreaterThan((await bar.boundingBox())!.x);
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(select).toContainText("Auto-apply");
  await expect(
    bar
      .getByRole("button", { name: "Save", exact: true })
      .locator("svg.lucide-check"),
  ).toBeVisible();
  await expect(
    main.locator('[data-slot="card"] button[type="submit"]'),
  ).toHaveCount(0);
  await expect(main.getByRole("note")).toHaveCount(0);
  await expect(select).toHaveAccessibleDescription(/top match/);
  await expect(main.getByRole("listitem").last()).toHaveCSS(
    "border-bottom-width",
    "0px",
  );
  const openSettings = async () => {
    await main.getByRole("button", { name: "Toggle navigation" }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: "Settings", exact: true })
      .click();
  };
  await openSettings();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(select).toContainText("Auto-apply");
  await bar.getByRole("button", { name: "Discard" }).click();
  await expect(select).toContainText("Suggest only");
  await expect(bar).toHaveCount(0);
  await choose();
  await openSettings();
  await confirm.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(base + "/settings");
});

test("estimate changes exclude hidden rules and recover from a failed initial read", async ({
  page,
}) => {
  const base = await workspacePath(page);
  let first = true;
  await page.route("**/api/graphql", (route) => {
    if (
      first &&
      route.request().postDataJSON().operationName === "IssueEstimation"
    ) {
      first = false;
      return route.fulfill({ status: 503 });
    }
    return route.continue();
  });
  await page.goto(base + "/settings/estimates");
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Retry" })).toBeVisible();
  await main.getByRole("button", { name: "Retry" }).click();
  const scale = main.getByRole("combobox", { name: "Estimation scale" });
  const choose = async (name: string) => {
    await scale.click();
    await page.getByRole("option", { name, exact: true }).click();
  };
  await choose("Fibonacci");
  await expect(main.locator('[data-slot="card"]')).toHaveCount(2);
  await main.getByRole("switch").first().click();
  await choose("Not in use");
  await expect(main.getByRole("switch")).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Save" })).toHaveCount(0);
  await choose("Fibonacci");
  await expect(main.getByRole("switch").first()).not.toBeChecked();
  await main.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Estimate settings saved")).toBeVisible();
  await main.getByRole("switch").first().click();
  await choose("Not in use");
  const update = page.waitForRequest(
    (r) =>
      r.url().endsWith("graphql") &&
      r.postDataJSON().operationName === "UpdateEstimation",
  );
  await main.getByRole("button", { name: "Save" }).click();
  expect((await update).postDataJSON().variables.input).toEqual({
    issueEstimationType: "NOT_USED",
  });
});

test("cycle bar tracks changes across the switch, schedule and rules cards", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.goto(base + "/settings/cycles");
  const main = page.getByRole("main");
  const save = main.getByRole("button", { name: "Save", exact: true });
  const cards = main.locator('[data-slot="card"]');
  await expect(cards).toHaveCount(2);
  await main.getByRole("switch", { name: "Enable cycles" }).click();
  await expect(cards).toHaveCount(3);
  await expect(
    cards.nth(0).getByRole("switch", { name: "Enable cycles" }),
  ).toBeChecked();
  await expect(cards.nth(1).getByLabel("Cycle duration")).toBeVisible();
  await expect(
    cards.nth(2).getByRole("switch", { name: "When work starts" }),
  ).toBeVisible();
  await save.click();
  await expect(page.getByText("Cycle settings saved")).toBeVisible();
  await expect(save).toHaveCount(0);
  const weeks = main.getByLabel("Cycle duration");
  await expect(weeks).toContainText("2 weeks");
  await chooseScheduleOption(page, "Cycle duration", "3 weeks");
  await expect(save).toBeVisible();
  await chooseScheduleOption(page, "Cycle duration", "2 weeks");
  await expect(save).toHaveCount(0);
  const completed = main.getByRole("switch", {
    name: "When work is completed",
  });
  const checked = await completed.isChecked();
  await completed.click();
  await main.getByRole("button", { name: "Discard" }).click();
  await expect(completed).toBeChecked({ checked });
});

test("general settings show localized write errors and preserve changes for retry", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.route("**/api/graphql", (route) =>
    route.request().postDataJSON().operationName ===
    "workspaceUpdateFromSettingsRoute"
      ? route.fulfill({ status: 503 })
      : route.continue(),
  );
  await page.goto(base + "/settings/general");
  const main = page.getByRole("main");
  const field = main.getByLabel("Name", { exact: true });
  const name = await field.inputValue();
  const save = main.getByRole("button", { name: "Save", exact: true });
  await field.fill("New name");
  await field.fill(name);
  await expect(save).toHaveCount(0);
  await field.fill("New name");
  await save.click();
  await expect(main.getByRole("alert")).toContainText(/save|update/i);
  await expect(field).toHaveValue("New name");
  await main.getByRole("button", { name: "Discard" }).click();
  await expect(field).toHaveValue(name);
  await expect(main.getByRole("alert")).toHaveCount(0);
});

test("editing a distant issue reveals the editor and protects the draft", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.setViewportSize({ width: 1280, height: 730 });
  const docs = Array.from(
    { length: 19 },
    (_, i) => "a" + i + ':issueCreate(input:{title:"Task ' + i + '"}){id}',
  ).join(" ");
  await graphqlRequest(
    page.request,
    "mutation{" + docs + "}",
    {},
    { "x-workspace": base.split("/")[2] },
  );
  await page.goto(base + "/settings");
  await page.getByRole("link", { name: "Issues", exact: true }).click();
  await issueAction(page, 1, "Edit");
  const title = page.getByLabel("Title", { exact: true });
  await expect(title).toBeInViewport();
  await title.fill("Unsaved draft");
  await page.goBack();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel" })
    .click();
  await expect(title).toHaveValue("Unsaved draft");
  await title.fill("Task 0");
  await page.goBack();
  await expect(page).toHaveURL(base + "/settings");
});

test("user and member details are links on desktop and mobile", async ({
  page,
}) => {
  const base = await workspacePath(page);
  for (const path of ["/admin/users", base + "/settings/members"]) {
    for (const width of [1350, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path);
      const link = page
        .getByRole("main")
        .locator('a[href^="' + path + '/"]')
        .filter({ hasNotText: /Create|Invite/ })
        .first();
      await expect(link).toBeVisible();
      await link.focus();
      await expect(link).toBeFocused();
      const href = await link.getAttribute("href");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(href!);
    }
  }
});

test("creating outside a search keeps filters and provides a link to the issue", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.goto(base + "/issues");
  const search = page.getByLabel("Search issues", { exact: true });
  await search.fill("nomatchxyz");
  await search.press("Enter");
  await expect(page.getByText("No matching results")).toBeVisible();
  const create = page.getByRole("button", { name: "Create", exact: true });
  await create.click();
  await page.getByLabel("Title", { exact: true }).fill("Different task");
  await create.click();
  await expect(search).toHaveValue("nomatchxyz");
  await page.getByRole("button", { name: "View issue", exact: true }).click();
  await expect(page).toHaveURL(/issues\/[^/?]+/);
});

test("Chinese save bar keeps concise action names on desktop and mobile", async ({
  page,
}) => {
  const base = await workspacePath(page);
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(base + "/settings/cycles");
  await page.getByRole("switch", { name: "启用迭代" }).click();
  const bar = page.getByRole("region", { name: "未保存的更改", exact: true });
  const discard = bar.getByRole("button", { name: "放弃", exact: true });
  const save = bar.getByRole("button", { name: "保存", exact: true });
  await expect(bar.getByRole("status")).toHaveText("未保存的更改");
  await expect(discard).toHaveText("放弃");
  await expect(save).toHaveText("保存");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(save).toBeVisible();
  await discard.click();
  await expect(bar).toBeHidden();
});
