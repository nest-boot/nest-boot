import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { clearListFilters } from "./utils/data-filter.js";
import { graphqlRequest } from "./utils/graphql.js";
import { createWorkspaceByApi } from "./utils/workspace.js";

for (const [resource, pageQuery, countQuery] of [
  ["issues", "WorkspaceIssueList", "WorkspaceIssueCount"],
  ["projects", "WorkspaceProjects", "WorkspaceProjectCount"],
] as const) {
  test(`${resource} use lowercase preset IDs and keep scope filters on custom views`, async ({
    page,
  }) => {
    await signInAsE2eAdministrator(page);
    const workspace = await createWorkspaceByApi(page, "Archive navigation");
    const path = "/workspaces/" + workspace.slug + "/" + resource;
    const params = () => new URL(page.url()).searchParams;
    const archive = { archived_at: { $ne: null } };
    const trash = { trashed_at: { $ne: null } };
    const requests = new Map<string, unknown>();
    page.on("request", (request) => {
      if (
        !request.url().endsWith("/api/graphql") ||
        request.method() !== "POST"
      )
        return;
      const { operationName, variables } = request.postDataJSON();
      requests.set(operationName, variables);
    });
    const view = (name: string) =>
      page.getByRole("button", { name: "View: " + name, exact: true });
    const select = (name: string) =>
      page.getByRole("menuitemradio", { name, exact: true });
    const check = async (viewId: string, filter?: object) => {
      await expect.poll(() => params().get("viewId")).toBe(viewId);
      for (const key of params().keys()) {
        expect([
          "viewId",
          "query",
          "filter",
          "columns",
          "labelColumn",
          "orderBy",
        ]).toContain(key);
      }
      expect(JSON.parse(params().get("filter") ?? "null")).toEqual(
        filter ?? null,
      );
      for (const operation of [pageQuery, countQuery]) {
        await expect
          .poll(() => requests.get(operation))
          .toMatchObject({
            includeArchived: filter === archive,
            includeTrashed: filter === trash,
            filter: filter ?? null,
          });
      }
    };
    await page.goto(
      path +
        "?" +
        new URLSearchParams({
          viewId: "archive",
          query: "release",
          filter: JSON.stringify(archive),
        }),
    );
    await expect(view("Archived")).toBeEnabled();
    await check("archive", archive);
    await clearListFilters(page);
    await expect.poll(() => params().has("query")).toBe(false);
    await check("archive", archive);
    await expect(page.getByRole("button", { name: "Reset view" })).toBeHidden();
    await view("Archived").click();
    await page.getByRole("menuitem", { name: "Actions for Archived" }).click();
    await page.getByRole("menuitem", { name: "Duplicate view" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("Past");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(view("Past")).toBeEnabled();
    await expect.poll(() => params().get("viewId")).toMatch(/^[\da-f-]{36}$/);
    const id = params().get("viewId")!;
    await check(id, archive);
    await page.reload();
    await expect(view("Past")).toBeEnabled();
    await check(id, archive);
    await view("Past").click();
    await select("Trash").click();
    await check("trash", trash);
    await page.reload();
    await expect(view("Trash")).toBeEnabled();
    await check("trash", trash);
    await view("Trash").click();
    await select("Active").click();
    await check("active");
  });
}

test("search keeps the issue table in place until replacement rows arrive", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "List refresh");
  await graphqlRequest(
    page.request,
    'mutation { a:issueCreate(input:{title:"Alpha"}){id} b:issueCreate(input:{title:"Beta"}){id} }',
    {},
    { "x-workspace": workspace.slug },
  );
  let release!: () => void;
  const response = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/graphql", async (route) => {
    const { operationName, variables } = route.request().postDataJSON();
    if (operationName === "WorkspaceIssueList" && variables.query === "Alpha")
      await response;
    await route.continue();
  });
  await page.goto("/workspaces/" + workspace.slug + "/issues");
  const filter = page.locator('[data-slot="data-filter"]');
  const input = filter.getByRole("combobox", { name: "Search issues" });
  const spinner = filter.locator('[data-slot="spinner"]');
  const display = filter.locator('[data-slot="data-filter-display"]');
  const old = page.getByText("Beta", { exact: true });
  await expect(old).toBeVisible();
  await expect(page.getByText("2 issues", { exact: true })).toBeVisible();
  const before = await old.boundingBox();
  try {
    await input.fill("Alpha");
    await input.press("Enter");
    await expect(spinner).toBeVisible();
    await expect(input).toBeEnabled();
    await expect(
      filter.locator('[data-slot="data-filter-search"] button svg').first(),
    ).toBeVisible();
    expect((await spinner.boundingBox())!.x).toBeLessThan(
      (await display.boundingBox())!.x,
    );
    await expect(old).toBeVisible();
    expect((await old.boundingBox())?.y).toBe(before?.y);
    await expect(page.getByText("2 issues", { exact: true })).toBeVisible();
  } finally {
    release();
  }
  await expect(spinner).toBeHidden();
  await expect(old).toHaveCount(0);
  await expect(page.getByText("1 issue", { exact: true })).toBeVisible();
});
