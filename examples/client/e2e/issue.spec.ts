import { expect, test } from "@playwright/test";

import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";

test("numbers issues within the selected workspace", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Engineering workspace");
  const otherWorkspace = await createWorkspaceByApi(page, "Other workspace");
  await page.goto("/workspaces/" + workspace.slug);
  await page.getByRole("link", { name: "Issues", exact: true }).click();

  async function switchWorkspace(target: typeof workspace) {
    await page.getByRole("button", { name: /^Workspace and account:/ }).click();
    await page
      .getByRole("menuitemradio", { name: target.name, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/${target.slug}$`));
    const issues = page.getByRole("link", { name: "Issues", exact: true });
    await expect(issues).toHaveAttribute(
      "href",
      `/workspaces/${target.slug}/issues`,
    );
    await issues.click();
  }

  async function createIssue(
    title: string,
    workspaceSelector: string,
    estimate?: number,
  ) {
    await page.getByRole("button", { name: "New issue", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    if (estimate != null) {
      await page.getByLabel("Estimate", { exact: true }).fill(String(estimate));
    }
    const [request] = await Promise.all([
      page.waitForRequest(
        (target) =>
          target.url().endsWith("/api/graphql") &&
          target.postDataJSON()?.operationName === "CreateIssue",
      ),
      page.getByRole("button", { name: "Save", exact: true }).click(),
    ]);
    expect(request.headers()["x-workspace"]).toBe(workspaceSelector);
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }

  await createIssue("Engineering issue", workspace.slug, 5);
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  const engineeringIssue = page.getByRole("listitem").filter({
    has: page.getByRole("button", { name: "Edit #1" }),
  });
  await expect(
    engineeringIssue.getByText("5 pts", { exact: true }),
  ).toBeVisible();
  await createIssue("Platform issue", workspace.slug);
  await expect(page.getByText("#2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit #1" }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    engineeringIssue.getByText("Done", { exact: true }),
  ).toBeVisible();

  await engineeringIssue
    .getByRole("link", { name: "Engineering issue", exact: true })
    .click();
  await expect(page.getByText("Estimate", { exact: true })).toBeVisible();
  await expect(page.getByText("5 pts", { exact: true })).toBeVisible();
  await expect(page.getByText("Started", { exact: true })).toBeVisible();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Issues", exact: true })
    .click();
  await expect(engineeringIssue).toBeVisible();
  await page.getByRole("button", { name: "Edit #1" }).click();
  await page.getByLabel("Estimate", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    engineeringIssue.getByText("5 pts", { exact: true }),
  ).toHaveCount(0);

  await switchWorkspace(otherWorkspace);
  await createIssue("Other engineering issue", otherWorkspace.slug);
  await expect(page.getByText("#1", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Engineering issue", { exact: true }),
  ).toHaveCount(0);

  await switchWorkspace(workspace);
  await expect(
    engineeringIssue.getByText("Done", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Other engineering issue", { exact: true }),
  ).toHaveCount(0);
});

test("restores issues from the archive and trash", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Issue lifecycle");
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "New issue", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Keep this issue");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const issue = page
    .getByRole("listitem")
    .filter({ hasText: "Keep this issue" });
  const view = page.getByRole("combobox", { name: "Issue view", exact: true });
  async function selectView(name: "Active" | "Archived" | "Trash") {
    await view.click();
    await page.getByRole("option", { name, exact: true }).click();
  }

  await issue.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(issue).toHaveCount(0);
  await selectView("Archived");
  await issue.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(issue).toHaveCount(0);
  await selectView("Active");
  await issue
    .getByRole("button", { name: "Move to trash", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Move to trash", exact: true })
    .click();
  await expect(issue).toHaveCount(0);
  await selectView("Trash");
  await issue.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(issue).toHaveCount(0);
  await selectView("Active");
  await expect(issue).toContainText("#1");
});
