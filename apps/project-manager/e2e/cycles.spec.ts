import { expect, test } from "@playwright/test";
import {
  chooseScheduleOption,
  openDatedCycleSetup,
  saveCycleSetup,
} from "./utils/cycle-settings.js";
import { issueAction } from "./utils/issue-table.js";
import { addListFilter, clearListFilters } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";

test("plans workspace cycles, assigns issues and filters the issue list", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Cycle planning");
  await graphqlRequest(
    page.request,
    'mutation { issueStatusCreate(input:{type:TRIAGE,name:"Incoming"}){id} workspaceSettingsUpdate(input:{triageEnabled:true}){settings{triageEnabled}} }',
    {},
    { "x-workspace": workspace.id },
  );
  await page.goto(`/workspaces/${workspace.slug}`);
  const cycles = page.getByRole("link", { name: "Cycles", exact: true });
  await expect(
    page.getByRole("link", { name: "Triage", exact: true }),
  ).toBeVisible();
  await expect(cycles).toHaveCount(0);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await openDatedCycleSetup(page);
  await chooseScheduleOption(page, "Cycle duration", "1 week");
  await expect(cycles).toHaveCount(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await cycles.click();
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
  await expect(status).toContainText("Backlog");
  await page.getByRole("combobox", { name: "Cycle", exact: true }).click();
  await page.getByRole("option", { name: /Cycle 1 ·/ }).click();
  await expect(status).toContainText("Todo");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const issue = page.getByRole("link", { name: "Review release notes" });
  await expect(issue).toBeVisible();
  await issueAction(page, 1, "Edit");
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
  await clearListFilters(page);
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

test("edits the next cycle and prevents two starts on the same day", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Cycle changes");
  await page.goto(`/workspaces/${workspace.slug}/cycles`);
  await openDatedCycleSetup(page);
  await saveCycleSetup(page);
  const actions = page.getByRole("button", { name: "Cycle actions" });
  const dialog = page.locator('[data-slot="dialog-content"]');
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
  await openDatedCycleSetup(page);
  await page
    .getByLabel("First day")
    .fill(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  await saveCycleSetup(page);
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
  await openDatedCycleSetup(page);
  const today = await page.getByLabel("First day").inputValue();
  await page
    .getByLabel("First day")
    .fill(
      new Date(Date.parse(today) + 3 * 86400000).toISOString().slice(0, 10),
    );
  await saveCycleSetup(page);
  await page.getByRole("button", { name: "Cycle actions" }).click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const dialog = page.locator('[data-slot="dialog-content"]');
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
  await issueAction(page, 1, "Edit");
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
    await issueAction(page, 1, "Edit");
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
  await page.getByRole("link", { name: "迭代设置" }).click();
  await page.getByRole("switch", { name: "启用迭代" }).click();
  await page.getByRole("combobox", { name: "开始日" }).click();
  await page.getByRole("option", { name: "指定日期" }).click();
  await chooseScheduleOption(page, "迭代时长", "1 周");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "保存", exact: true }),
  ).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(`/workspaces/${workspace.slug}/cycles`);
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
