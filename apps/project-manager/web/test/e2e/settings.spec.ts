import { expect, test } from "@playwright/test";
import { chooseScheduleOption } from "./utils/cycle-settings.js";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { createWorkspaceByApi } from "./utils/workspace.js";

test("navigates workspace settings from grouped rows and returns from each detail", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Workspace settings");
  const base = "/workspaces/" + workspace.slug;
  const main = page.getByRole("main");
  const requests = new Set<string>();
  page.on("request", (request) => {
    if (request.url().endsWith("/api/graphql") && request.method() === "POST")
      requests.add(request.postDataJSON().operationName);
  });
  await page.goto(base + "/settings");
  await expect(main.locator('[data-slot="page-description"]')).toHaveText(
    "Manage your workspace and members, and configure issues, projects, and workflows.",
  );
  const sidebar = page.locator('[data-slot="sidebar"]');
  await expect(
    sidebar.getByRole("link", {
      name: /^(Members|Background jobs|API Keys|Agent skills)$/,
    }),
  ).toHaveCount(0);
  const workspaceLinks = main
    .getByRole("list", { name: "Workspace", exact: true })
    .getByRole("link");
  const workspaceNames = [
    "General",
    "Members",
    "Background jobs",
    "API Keys",
    "Agent skills",
  ];
  await expect(workspaceLinks).toHaveCount(workspaceNames.length);
  for (const [index, name] of workspaceNames.entries()) {
    await expect(workspaceLinks.nth(index)).toHaveAccessibleName(name);
  }
  await expect(main.getByRole("list")).toHaveCount(4);
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "Workspace",
    "Issues",
    "Projects",
    "Workflows",
  ]);
  await expect(main.locator('[data-slot="card"] h2')).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "Labels", exact: true }),
  ).toContainText("No labels");
  await expect(
    main.getByRole("link", { name: "Issue statuses" }),
  ).toContainText(/\d+ statuses/);
  await expect(
    main.getByRole("link", { name: "Issue estimates" }),
  ).toContainText("Not in use");
  await expect(
    main.getByRole("link", { name: "Triage settings" }),
  ).toContainText("Off");
  await expect(
    main.getByRole("link", { name: "Cycle settings" }),
  ).toContainText("Off");
  expect(requests.has("WorkspaceCycleSettings")).toBe(false);
  await expect(main.getByRole("textbox")).toHaveCount(0);
  expect(requests.has("WorkspaceTriageSettings")).toBe(false);
  expect(requests.has("IssueEstimation")).toBe(false);
  const destinations = [
    ["Cycle settings", "settings/cycles"],
    ["General", "settings/general"],
    ["Members", "settings/members"],
    ["Background jobs", "settings/jobs"],
    ["API Keys", "settings/api-keys"],
    ["Agent skills", "settings/agent-skills"],
    ["Labels", "settings/issue-labels"],
    ["Issue statuses", "settings/issue-statuses"],
    ["Issue estimates", "settings/estimates"],
    ["Triage settings", "settings/triage"],
    ["Project labels", "settings/project-labels"],
    ["Project statuses", "settings/project-statuses"],
  ];
  await expect(main.getByRole("listitem")).toHaveCount(destinations.length);
  for (const [name, path] of destinations) {
    const link = page.getByRole("link", { name, exact: true });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute("href", base + "/" + path);
    await link.click();
    await expect(
      main.getByRole("heading", { name, level: 1, exact: true }),
    ).toBeVisible();
    await expect(
      sidebar.getByRole("link", { name: "Settings", exact: true }),
    ).toHaveAttribute("data-active");
    await main.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(page).toHaveURL(base + "/settings");
  }
});

test("hides empty settings groups and prevents restricted deep links from loading settings", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Restricted settings");
  const settings = "/workspaces/" + workspace.slug + "/settings";
  const requests = new Set<string>();
  await page.route("**/api/graphql", async (route) => {
    const { operationName } = route.request().postDataJSON();
    requests.add(operationName);
    if (operationName !== "getCurrentWorkspaceFromWorkspaceLayout")
      return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.data.currentAbilityRules.push({
      actions: ["read"],
      subjects: [
        "Cycle",
        "WorkspaceMember",
        "WorkspaceApiKey",
        "AgentSkill",
        "IssueLabel",
        "IssueStatus",
        "ProjectLabel",
        "ProjectStatus",
      ],
      fields: null,
      conditions: null,
      reason: null,
      inverted: true,
    });
    return route.fulfill({ response, json });
  });
  const main = page.getByRole("main");
  for (const path of [
    "/estimates",
    "/triage",
    "/cycles",
    "/agent-skills",
    "/agent-skills/00000000-0000-4000-8000-000000000001",
  ]) {
    await page.goto(settings + path);
    await expect(page).toHaveURL(settings);
    await expect(main.getByRole("link", { name: "General" })).toBeVisible();
    await expect(main.getByRole("list")).toHaveCount(1);
    await expect(
      main.getByRole("link", { name: "Background jobs" }),
    ).toBeVisible();
    await expect(main.getByRole("link")).toHaveCount(2);
  }
  expect(requests.has("IssueEstimation")).toBe(false);
  expect(requests.has("WorkspaceTriageSettings")).toBe(false);
  expect(requests.has("WorkspaceSettingsOverview")).toBe(false);
  expect(requests.has("WorkspaceAgentSkillsList")).toBe(false);
  expect(requests.has("WorkspaceAgentSkill")).toBe(false);
  expect(requests.has("WorkspaceCycleSettings")).toBe(false);
});

test("keeps summaries scoped and links usable when the overview fails", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const first = await createWorkspaceByApi(page, "Estimate enabled");
  const second = await createWorkspaceByApi(page, "Estimate disabled");
  await page.setViewportSize({ width: 360, height: 760 });
  const main = page.getByRole("main");
  const estimates = main.getByRole("link", {
    name: "Issue estimates",
    exact: true,
  });
  await page.goto("/workspaces/" + first.slug + "/settings/estimates");
  await expect(main.getByRole("switch")).toHaveCount(0);
  const scale = main.getByRole("combobox", { name: "Estimation scale" });
  await expect(scale).toHaveAccessibleDescription(/Count issues/);
  await scale.click();
  await page.getByRole("option", { name: /Fibonacci/ }).click();
  await expect(main.getByRole("switch")).toHaveCount(3);
  await expect(scale).toHaveAccessibleDescription(/1, 2, 3, 5, 8/);
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Estimate settings saved")).toBeVisible();
  await main.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(estimates).toHaveAccessibleDescription(/Fibonacci/);
  expect(
    await main.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
  await page.goto("/workspaces/" + second.slug + "/settings");
  await expect(estimates).toContainText("Not in use");
  await page.route("**/api/graphql", async (route) => {
    if (
      route.request().postDataJSON().operationName !==
      "WorkspaceSettingsOverview"
    )
      return route.continue();
    await route.fulfill({
      json: { errors: [{ message: "Summary unavailable" }] },
    });
  });
  const failed = page.waitForResponse(
    (res) =>
      res.url().endsWith("/api/graphql") &&
      res.request().postDataJSON().operationName ===
        "WorkspaceSettingsOverview",
  );
  await page.reload();
  await failed;
  await expect(estimates).toBeVisible();
  await expect(estimates).not.toContainText("Not in use");
  await estimates.focus();
  await page.keyboard.press("Enter");
  await expect(
    main.getByRole("combobox", { name: "Estimation scale" }),
  ).toBeVisible();
});

test("disabling cycles only submits the switch and preserves the saved schedule", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Scheduling");
  await page.goto("/workspaces/" + workspace.slug + "/settings/cycles");
  const main = page.getByRole("main");
  const scheduling = main.getByRole("switch", { name: "Enable cycles" });
  const completed = main.getByRole("switch", {
    name: "When work is completed",
  });
  const weeks = main.getByLabel("Cycle duration");
  await expect(completed).toBeDisabled();
  await expect(weeks).toBeHidden();
  await scheduling.click();
  await expect(weeks).toContainText("2 weeks");
  await expect(
    main.getByRole("combobox", { name: "Cycle start" }),
  ).toHaveAccessibleDescription(/Next cycle begins/);
  await chooseScheduleOption(page, "Cycle duration", "3 weeks");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Cycle settings saved")).toBeVisible();
  await page.reload();
  await expect(weeks).toContainText("3 weeks");
  await chooseScheduleOption(page, "Cycle duration", "4 weeks");
  await completed.click();
  await page.setViewportSize({ width: 382, height: 580 });
  await scheduling.click();
  await expect(completed).toBeDisabled();
  const warning = main.getByRole("alert");
  await expect(warning).toContainText("Disabling closes the current cycle");
  await expect(warning).toBeInViewport({ ratio: 1 });
  expect((await warning.boundingBox())!.y).toBeLessThan(
    (await completed.boundingBox())!.y,
  );
  const update = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/graphql") &&
      req.postDataJSON().operationName === "CycleSettingsUpdate",
  );
  await main.getByRole("button", { name: "Disable cycles" }).click();
  expect((await update).postDataJSON().variables.input).toEqual({
    cyclesEnabled: false,
  });
  await expect(completed).toBeChecked();
  await expect(completed).toBeDisabled();
  await expect(weeks).toBeHidden();
  await scheduling.click();
  await expect(weeks).toContainText("3 weeks");
});

test("only requests permitted summaries and marks a partial label page", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Label settings");
  await page.route("**/api/graphql", async (route) => {
    const request = route.request();
    const { operationName, variables } = request.postDataJSON();
    if (operationName === "WorkspaceSettingsOverview") {
      expect(request.headers()["x-workspace"]).toBe(workspace.slug);
      expect(variables).toEqual({
        issueLabels: true,
        issueStatuses: false,
        projectLabels: false,
        projectStatuses: false,
        planning: false,
      });
      return route.fulfill({
        json: {
          data: {
            currentWorkspace: { __typename: "Workspace", id: workspace.id },
            issueLabels: {
              edges: Array.from({ length: 20 }, (_, id) => ({
                node: { id: String(id) },
              })),
              pageInfo: { hasNextPage: true },
            },
          },
        },
      });
    }
    if (operationName !== "getCurrentWorkspaceFromWorkspaceLayout")
      return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.data.currentAbilityRules.push({
      actions: ["read"],
      subjects: [
        "Cycle",
        "IssueStatus",
        "ProjectLabel",
        "ProjectStatus",
        "WorkspaceMember",
      ],
      fields: null,
      conditions: null,
      reason: null,
      inverted: true,
    });
    await route.fulfill({ response, json });
  });
  await page.goto("/workspaces/" + workspace.slug + "/settings");
  const main = page.getByRole("main");
  await expect(main.getByRole("link")).toHaveCount(5);
  await expect(
    main.getByRole("link", { name: "Background jobs" }),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "API Keys", exact: true }),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "Members", exact: true }),
  ).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "Labels", exact: true }),
  ).toContainText("20+");
});
