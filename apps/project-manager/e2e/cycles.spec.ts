import { expect, test } from "@playwright/test";
import { clickPageAction } from "./utils/page-actions.js";
import { issueAction } from "./utils/issue-table.js";
import { addListFilter } from "./utils/data-filter.js";

import { registerUserByApi, signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { uniqueSeed } from "./utils/unique";
import {
  addWorkspaceMemberByApi,
  createWorkspaceByApi,
} from "./utils/workspace";

test("plans workspace cycles, assigns issues and filters the issue list", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Cycle planning");
  await graphqlRequest(
    page.request,
    'mutation { issueStatusCreate(input:{type:TRIAGE,name:"Incoming"}){id} }',
    {},
    { "x-workspace": workspace.id },
  );
  await page.goto(`/workspaces/${workspace.slug}`);
  const cycles = page.getByRole("link", { name: "Cycles", exact: true });
  await cycles.click();
  await page.getByLabel("Weeks per cycle").fill("1");
  await page.getByRole("button", { name: "Enable cycles" }).click();
  await expect(
    page.getByRole("button", { name: /Cycle 1 Current/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-slot="page-primary-action"]')).toHaveText(
    "Cycle settings",
  );
  await page.getByRole("link", { name: "Manage issues" }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Review release notes");
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toContainText("Incoming");
  await page.getByRole("combobox", { name: "Cycle", exact: true }).click();
  await page.getByRole("option", { name: /Cycle 1 ·/ }).click();
  await expect(status).toContainText("Todo");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const issue = page.getByRole("link", { name: "Review release notes" });
  await expect(issue).toBeVisible();
  await issueAction(page, 1, "Edit #1");
  const cycle = page.getByRole("combobox", { name: "Cycle", exact: true });
  for (const name of ["Backlog", "Todo"]) {
    await status.click();
    await page.getByRole("option", { name, exact: true }).click();
  }
  await expect(cycle).toContainText("Cycle 1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(cycle).toHaveCount(0);
  await addListFilter(page, "Cycle", null);
  await expect(issue).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Cycle is empty/ }),
  ).toBeVisible();
  await expect(issue).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await addListFilter(page, "Cycle", /Cycle 1 ·/);
  await expect(issue).toBeVisible();
  await cycles.click();
  await expect(
    page.getByRole("progressbar", { name: "Cycle progress" }),
  ).toHaveAttribute("value", "0");
  await expect(page.getByText("0 of 1 completed")).toBeVisible();
  await expect(issue).toBeVisible();
  await page.getByRole("button", { name: /Cycle 2 Upcoming/ }).click();
  await expect(page.getByText(/No issues in this cycle/)).toBeVisible();
  await expect(
    page.getByText(/Estimated capacity · 5 issues · 5 per active member/),
  ).toBeVisible();
});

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
      page.getByText(
        "You need permission to configure cycles to enable them here.",
      ),
    ).toBeVisible();
    await openWithGrant("CYCLE__WRITE");
    await expect(
      page.getByRole("button", { name: "Enable cycles" }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Enable cycles" }).click();
    await expect(
      page.getByRole("button", { name: "Cycle settings" }),
    ).toBeVisible();
    await openWithGrant("WORKSPACE__UPDATE");
    await expect(
      page.getByRole("button", { name: "Cycle actions" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Cycle settings" }).click();
    const dialog = page.getByRole("dialog", { name: /^Cycle settings$/ });
    await expect(
      dialog.getByRole("switch", { name: "Automatic scheduling" }),
    ).toBeDisabled();
    await expect(dialog.getByLabel("Weeks per cycle")).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "Save", exact: true }),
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
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await page.getByRole("button", { name: "Enable cycles" }).click();
  const settings = page.getByRole("button", {
    name: "Cycle settings",
    exact: true,
  });
  const dialog = page.getByRole("dialog", { name: /^Cycle settings$/ });
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  const toggle = (name: string) =>
    dialog.getByRole("switch", { name, exact: true });
  const scheduling = toggle("Automatic scheduling");
  const started = toggle("When work starts");
  const completed = toggle("When work is completed");
  const lock = toggle("Require a cycle for active issues");
  await settings.click();
  await dialog.getByLabel("Weeks per cycle").fill("3");
  await dialog.getByLabel("Weeks between cycles").fill("1");
  await dialog.getByRole("combobox", { name: "Upcoming cycles" }).click();
  await expect(
    page.getByRole("option", { name: "5", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("option", { name: "6", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Start day" }).click();
  await page.getByRole("option", { name: "Wednesday" }).click();
  await expect(started).toBeChecked();
  await expect(completed).toBeChecked();
  await lock.click();
  await expect(started).toBeDisabled();
  await expect(started).not.toBeChecked();
  await expect(
    dialog.getByRole("radio", { name: "Leave existing issues unchanged" }),
  ).toBeChecked();
  await dialog.getByRole("radio", { name: "Move to backlog" }).click();
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: /Cycle 7 Upcoming/ }),
  ).toBeVisible();
  await page.reload();
  await settings.click();
  await expect(dialog.getByLabel("Weeks per cycle")).toHaveValue("3");
  await expect(dialog.getByLabel("Weeks between cycles")).toHaveValue("1");
  await expect(
    dialog.getByRole("combobox", { name: "Start day" }),
  ).toContainText("Wednesday");
  await expect(started).not.toBeChecked();
  for (const option of [completed, lock]) await expect(option).toBeChecked();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await scheduling.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "removes all future cycles",
  );
  await dialog.getByRole("button", { name: "Disable cycles" }).click();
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
  await save.click();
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

test("configures the first schedule by weekday on a narrow screen", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Weekly schedule");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await clickPageAction(page, "Set up by weekday");
  const dialog = page.getByRole("dialog", { name: /^Cycle settings$/ });
  await dialog.getByRole("combobox", { name: "Upcoming cycles" }).click();
  await page.getByRole("option", { name: "1", exact: true }).click();
  await dialog.getByLabel("Weeks between cycles").fill("2");
  await expect(dialog.getByText(/weekday after today/)).toBeVisible();
  const weekday = new Intl.DateTimeFormat("en", {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date());
  await dialog.getByRole("combobox", { name: "Start day" }).click();
  await page.getByRole("option", { name: weekday, exact: true }).click();

  await expect(
    dialog.getByRole("switch", { name: "Automatic scheduling" }),
  ).toHaveCount(0);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await dialog.getByRole("button", { name: "Enable cycles" }).click();
  const picker = page.getByRole("combobox", { name: "Cycle", exact: true });
  await expect(picker).toContainText("Cycle 1");
  await picker.click();
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByText("No active cycle")).toBeVisible();
  await clickPageAction(page, "Cycle settings");
  await expect(
    dialog.getByRole("switch", { name: "When work starts" }),
  ).toBeChecked();
  await expect(dialog.getByLabel("Weeks between cycles")).toHaveValue("2");
});

test("edits the next cycle and prevents two starts on the same day", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Cycle changes");
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await page.getByRole("button", { name: "Enable cycles" }).click();
  const actions = page.getByRole("button", { name: "Cycle actions" });
  const dialog = page.getByRole("dialog");
  const choose = async (name: string) => {
    await actions.click();
    await page.getByRole("menuitem", { name }).click();
    await expect(dialog).toBeVisible();
  };
  await choose("End cycle today");
  await dialog.getByRole("button", { name: "End cycle today" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: /Cycle 2 Upcoming/ }).click();
  await choose("Edit");
  await expect(dialog.getByLabel("Start date")).toHaveAttribute(
    "min",
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  );
  await dialog.getByLabel("Cycle name").fill("Release 009");
  await dialog.getByLabel("Description").fill("Review migration notes");
  const end = dialog.getByLabel("End date");
  const date = new Date(Date.parse(await end.inputValue()) - 86400000)
    .toISOString()
    .slice(0, 10);
  await end.fill(date);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Release 009" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Cycle 3 Upcoming/ }),
  ).toContainText("Release 010");
  await expect(page.getByText("Review migration notes")).toBeVisible();
  await choose("Edit");
  await expect(end).toHaveValue(date);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await actions.click();
  await expect(
    page.getByRole("menuitem", { name: "Start cycle today" }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Cycle 2 Upcoming/ }),
  ).toContainText("Release");
  await choose("Edit");
  await expect(dialog.getByLabel("End date")).toBeVisible();
  await expect(dialog.getByLabel("Start date")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /Cycle 2 Upcoming/ }).click();
  await choose("Shift cycles");
  await dialog.getByLabel("Days to shift").fill("2");
  await dialog.getByRole("button", { name: "Shift cycles" }).click();
  await expect(dialog).toBeHidden();
  await choose("Edit");
  await expect(end).toHaveValue(
    new Date(Date.parse(date) + 2 * 86400000).toISOString().slice(0, 10),
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await choose("Archive");
  await dialog.getByRole("button", { name: "Archive cycle" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: /Cycle 3 Upcoming/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Cycle 4 Upcoming/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Cycle 2 Upcoming/ }),
  ).toHaveCount(0);
});

test("starts a future first cycle immediately", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Start earlier");
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await page
    .getByLabel("First day")
    .fill(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Enable cycles" }).click();
  await page.getByRole("button", { name: "Cycle actions" }).click();
  await page.getByRole("menuitem", { name: "Start cycle today" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Start cycle today" })
    .click();
  await expect(
    page.getByRole("button", { name: /Cycle 1 Current/ }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("edits the first scheduled start to today", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Move start");
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  const today = await page.getByLabel("First day").inputValue();
  await page
    .getByLabel("First day")
    .fill(
      new Date(Date.parse(today) + 3 * 86400000).toISOString().slice(0, 10),
    );
  await page.getByRole("button", { name: "Enable cycles" }).click();
  await page.getByRole("button", { name: "Cycle actions" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Start date").fill(today);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Cycle 1 Current/ }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("preserves an explicit no-cycle choice when only the title changes", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Manual unscheduling");
  const headers = { "x-workspace": workspace.id };
  const { cyclesEnable } = await graphqlRequest<{
    cyclesEnable: { id: string };
  }>(
    page.request,
    "mutation($input:CyclesEnableInput!){cyclesEnable(input:$input){id}}",
    {
      input: {
        startDate: new Date().toISOString().slice(0, 10),
        durationWeeks: 1,
      },
    },
    headers,
  );
  const { issueCreate } = await graphqlRequest<{ issueCreate: { id: string } }>(
    page.request,
    'mutation($cycleId:ID!){workspaceSettingsUpdate(input:{cycleLockToActive:true}){settings{cyclesEnabled}} issueCreate(input:{title:"Manual choice",cycleId:$cycleId}){id}}',
    { cycleId: cyclesEnable.id },
    headers,
  );
  const variables = { id: issueCreate.id };
  await graphqlRequest(
    page.request,
    "mutation($id:ID!){issueUpdate(id:$id,input:{cycleId:null}){id}}",
    variables,
    headers,
  );
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await issueAction(page, 1, "Edit #1");
  await expect(
    page.getByRole("combobox", { name: "Cycle", exact: true }),
  ).toContainText("No cycle");
  await page.getByLabel("Title", { exact: true }).fill("Still unscheduled");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Still unscheduled", { exact: true }),
  ).toBeVisible();
  expect(
    await graphqlRequest(
      page.request,
      "query($id:ID!){issue(id:$id){cycle{id}}}",
      variables,
      headers,
    ),
  ).toMatchObject({ issue: { cycle: null } });
});

for (const enabled of [true, false])
  test(`reopens a past issue with scheduling ${enabled ? "enabled" : "disabled"}`, async ({
    page,
  }) => {
    await signInAsE2eAdministrator(page);
    const workspace = await createWorkspaceByApi(page, "Reopen cycle");
    const headers = { "x-workspace": workspace.id };
    const { selectedWorkspace } = await graphqlRequest<{
      selectedWorkspace: {
        issueStatuses: { edges: Array<{ node: { id: string; type: string } }> };
      };
    }>(
      page.request,
      "query{selectedWorkspace{issueStatuses(first:20){edges{node{id type}}}}}",
      {},
      headers,
    );
    const status = selectedWorkspace.issueStatuses.edges.find(
      ({ node }) => node.type === "COMPLETED",
    )?.node;
    const { cyclesEnable } = await graphqlRequest<{
      cyclesEnable: { id: string };
    }>(
      page.request,
      "mutation($day:Date!){cyclesEnable(input:{startDate:$day,durationWeeks:1}){id}}",
      { day: new Date().toISOString().slice(0, 10) },
      headers,
    );
    const { issueCreate } = await graphqlRequest<{
      issueCreate: { id: string };
    }>(
      page.request,
      'mutation($status:ID!,$cycle:ID!){issueCreate(input:{title:"Reopening",statusId:$status,cycleId:$cycle}){id} off:workspaceSettingsUpdate(input:{cyclesEnabled:false}){settings{cyclesEnabled}}}',
      { status: status?.id, cycle: cyclesEnable.id },
      headers,
    );
    if (enabled)
      await graphqlRequest(
        page.request,
        "mutation{workspaceSettingsUpdate(input:{cyclesEnabled:true}){settings{cyclesEnabled}}}",
        {},
        headers,
      );
    await page.goto(`/workspaces/${workspace.slug}/issues`);
    await issueAction(page, 1, "Edit #1");
    await page.getByRole("combobox", { name: "Status", exact: true }).click();
    await page.getByRole("option", { name: "Todo", exact: true }).click();
    const cycle = page.getByRole("combobox", { name: "Cycle", exact: true });
    if (enabled) {
      await expect(cycle).toContainText("Automatic · Cycle 2");
      await cycle.click();
      await page.getByRole("option", { name: /Cycle 3 ·/ }).click();
      await cycle.click();
      await page.getByRole("option", { name: "No cycle", exact: true }).click();
    } else {
      await expect(cycle).toContainText("Cycle 1");
    }
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(cycle).toHaveCount(0);
    expect(
      await graphqlRequest(
        page.request,
        "query($id:ID!){issue(id:$id){cycle{id} status{type}}}",
        { id: issueCreate.id },
        headers,
      ),
    ).toMatchObject({
      issue: {
        cycle: enabled ? null : { id: cyclesEnable.id },
        status: { type: "UNSTARTED" },
      },
    });
  });

test("Chinese capacity distinguishes task count from story points", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Cycle units");
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await page.getByLabel("每次迭代周数").fill("1");
  await page.getByRole("button", { name: "启用迭代" }).click();
  const next = page.getByRole("button", { name: /第 2 次迭代/ });
  await next.click();
  await expect(
    page.getByText(/预计容量 · 5 个任务 · 每名活跃成员每周 5 个任务/),
  ).toBeVisible();
  await graphqlRequest(
    page.request,
    "mutation {workspaceSettingsUpdate(input:{issueEstimationType:FIBONACCI}){settings{issueEstimationType}}}",
    {},
    { "x-workspace": workspace.slug },
  );
  await page.reload();
  await next.click();
  await expect(
    page.getByText(/预计容量 · 5 点 · 每名活跃成员每周 5 点/),
  ).toBeVisible();
  await expect(page.getByText(/未估算的任务按 1 点计算/)).toBeVisible();
});
