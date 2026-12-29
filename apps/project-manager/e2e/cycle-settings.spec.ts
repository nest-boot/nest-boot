import { expect, test } from "@playwright/test";
import { clickPageAction } from "./utils/page-actions.js";
import { registerUserByApi, signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { uniqueSeed } from "./utils/unique.js";
import {
  addWorkspaceMemberByApi,
  createWorkspaceByApi,
} from "./utils/workspace.js";
import {
  chooseScheduleOption,
  openDatedCycleSetup,
  saveCycleSetup,
} from "./utils/cycle-settings.js";

test("cycle setup follows the cycle grant independently of workspace updates", async ({
  page,
  browser,
}) => {
  const seed = uniqueSeed("cycle-grant");
  const owner = await browser.newPage();
  try {
    await signInAsE2eAdministrator(owner);
    const workspace = await createWorkspaceByApi(owner, seed);
    const email = `${seed}@example.com`;
    await registerUserByApi(page.request, { email, name: "Cycle planner" });
    const id = await addWorkspaceMemberByApi(owner, workspace.id, email);
    const openWithGrant = async (permission: string) => {
      await graphqlRequest(
        owner.request,
        "mutation ($id: ID!, $input: WorkspaceMemberPermissionsSetInput!) { workspaceMemberPermissionsSet(id: $id, input: $input) { id } }",
        { id, input: { permissions: [permission] } },
        { "x-workspace": workspace.id },
      );
      await page.goto(`/workspaces/${workspace.slug}/cycles`);
    };
    await openWithGrant("WORKSPACE__UPDATE");
    await expect(
      page.getByText("You need permission to configure cycles to enable them."),
    ).toBeVisible();
    await openWithGrant("CYCLE__WRITE");
    await openDatedCycleSetup(page);
    await saveCycleSetup(page);
    await expect(
      page.getByRole("link", { name: "Cycle settings" }),
    ).toBeVisible();
    await openWithGrant("WORKSPACE__UPDATE");
    await expect(
      page.getByRole("button", { name: "Cycle actions" }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Cycle settings" }).click();
    const main = page.getByRole("main");
    await expect(
      main.getByRole("switch", { name: "Enable cycles" }),
    ).toBeDisabled();
    await expect(main.getByLabel("Cycle duration")).toBeDisabled();
    await expect(
      main.getByRole("button", { name: "Save", exact: true }),
    ).toHaveCount(0);
  } finally {
    await owner.close();
  }
});

test("saves scheduling and assignment rules, disables and re-enables cycles", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Automation settings");
  const sidebarCycles = page.getByRole("link", { name: "Cycles", exact: true });
  const sidebarTriage = page.getByRole("link", { name: "Triage", exact: true });
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await openDatedCycleSetup(page);
  await saveCycleSetup(page);
  const settings = page.getByRole("link", {
    name: "Cycle settings",
    exact: true,
  });
  const main = page.getByRole("main");
  const save = main.getByRole("button", { name: "Save", exact: true });
  const toggle = (name: string) =>
    main.getByRole("switch", { name, exact: true });
  const scheduling = toggle("Enable cycles");
  const started = toggle("When work starts");
  const completed = toggle("When work is completed");
  const lock = toggle("Require a cycle for active issues");
  await settings.click();
  await chooseScheduleOption(page, "Cycle duration", "3 weeks");
  await chooseScheduleOption(page, "Cooldown duration", "1 week");
  await main.getByRole("combobox", { name: "Auto-create cycles" }).click();
  await expect(
    page.getByRole("option", { name: "5 cycles", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("option", { name: "6 cycles", exact: true }).click();
  await main.getByRole("combobox", { name: "Cycle start" }).click();
  await page.getByRole("option", { name: "Wednesday" }).click();
  await expect(started).toBeChecked();
  await expect(completed).toBeChecked();
  await lock.click();
  await expect(started).toBeDisabled();
  await expect(started).not.toBeChecked();
  await expect(
    main.getByRole("radio", { name: "Leave existing issues unchanged" }),
  ).toBeChecked();
  await main.getByRole("radio", { name: "Move to backlog" }).click();
  await save.click();
  await expect(save).toBeHidden();
  await page.goBack();
  await expect(
    page.getByRole("button", { name: /Cycle 7 Upcoming/ }),
  ).toBeVisible();
  await page.reload();
  await settings.click();
  await expect(main.getByLabel("Cycle duration")).toContainText("3 weeks");
  await expect(main.getByLabel("Cooldown duration")).toContainText("1 week");
  await expect(
    main.getByRole("combobox", { name: "Cycle start" }),
  ).toContainText("Wednesday");
  await expect(started).not.toBeChecked();
  for (const option of [completed, lock]) await expect(option).toBeChecked();
  await expect(main.getByRole("radio")).toHaveCount(0);
  await scheduling.click();
  await expect(main.getByRole("alert")).toContainText(
    "removes all future cycles",
  );
  const disable = main.getByRole("button", { name: "Disable cycles" });
  await expect(sidebarCycles).toBeVisible();
  await expect(sidebarTriage).toHaveCount(0);
  await disable.click();
  await expect(disable).toBeHidden();
  await expect(sidebarCycles).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByText("Cycles disabled", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Cycle 1 Past/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Unfinished at close" }).click();
  await expect(page.getByText("No unfinished issues at close.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Upcoming/ })).toHaveCount(0);
  await settings.click();
  await scheduling.click();
  await expect(sidebarCycles).toHaveCount(0);
  await saveCycleSetup(page);
  await expect(sidebarCycles).toBeVisible();
  await expect(sidebarTriage).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Cycle 2 Upcoming/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Cycle 2 Upcoming/ }).click();
  await page.getByRole("button", { name: "Cycle actions" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Edit cycle" });
  await expect(edit.getByLabel("Start date")).toHaveAttribute(
    "min",
    new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  );
  await edit.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("link", { name: "Manage issues" }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Todo", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Cycle", exact: true }),
  ).toContainText("Automatic · Cycle 2");
  await page
    .getByLabel("Title", { exact: true })
    .fill("Automatically planned work");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Automatically planned work" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Cycles", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Automatically planned work" }),
  ).toBeVisible();
});

test("centers the standalone cycle switch in its card", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Cycle alignment");
  await page.goto(`/workspaces/${workspace.slug}/settings/cycles`);
  const toggle = page.getByRole("switch", { name: "Enable cycles" });
  await expect(toggle).toBeVisible();
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const spacing = await toggle.evaluate((element) => {
      const card = element
        .closest('[data-slot="card"]')!
        .getBoundingClientRect();
      const control = element.getBoundingClientRect();
      return {
        top: control.top - card.top,
        bottom: card.bottom - control.bottom,
      };
    });
    expect(spacing.top).toBeCloseTo(spacing.bottom, 0);
  }
});

test("configures the first schedule by weekday on a narrow screen", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Weekly schedule");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await page.getByRole("link", { name: "Cycle settings" }).click();
  await expect(
    page.getByRole("switch", { name: "When work starts" }),
  ).toBeDisabled();
  await page.getByRole("switch", { name: "Enable cycles" }).click();
  const main = page.getByRole("main");
  await main.getByRole("combobox", { name: "Auto-create cycles" }).click();
  await page.getByRole("option", { name: "1 cycle", exact: true }).click();
  await chooseScheduleOption(page, "Cooldown duration", "2 weeks");
  await expect(main.getByText(/Next cycle begins/)).toBeVisible();
  const weekday = new Intl.DateTimeFormat("en", {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date());
  await main.getByRole("combobox", { name: "Cycle start" }).click();
  await page.getByRole("option", { name: weekday, exact: true }).click();

  await expect(
    main.getByRole("switch", { name: "Enable cycles" }),
  ).toBeChecked();
  expect(await main.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await saveCycleSetup(page);
  const picker = page.getByRole("combobox", { name: "Cycle", exact: true });
  await expect(picker).toContainText("Cycle 1");
  await picker.click();
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByText("No active cycle")).toBeVisible();
  await clickPageAction(page, "Cycle settings");
  await expect(
    main.getByRole("switch", { name: "When work starts" }),
  ).toBeChecked();
  await expect(main.getByLabel("Cooldown duration")).toContainText("2 weeks");
});
