import { expect, test } from "@playwright/test";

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
  await page.goto(`/workspaces/${workspace.slug}`);
  const cycles = page.getByRole("link", { name: "Cycles", exact: true });
  await cycles.click();
  await page.getByLabel("Weeks per cycle").fill("1");
  await page.getByRole("button", { name: "Enable cycles" }).click();
  await expect(
    page.getByRole("button", { name: /Cycle 1 Current/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Manage issues" }).click();
  await page.getByRole("button", { name: "New issue", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Review release notes");
  await page.getByRole("combobox", { name: "Cycle", exact: true }).click();
  await page.getByRole("option", { name: /Cycle 1 ·/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const issue = page.getByRole("link", { name: "Review release notes" });
  await expect(issue).toBeVisible();
  await page.getByRole("combobox", { name: "Filter by cycle" }).click();
  await page.getByRole("option", { name: "No cycle" }).click();
  await expect(issue).toHaveCount(0);
  await page.getByRole("combobox", { name: "Filter by cycle" }).click();
  await page.getByRole("option", { name: /Cycle 1 ·/ }).click();
  await expect(issue).toBeVisible();
  await cycles.click();
  await expect(page.getByText("0 of 1 completed")).toBeVisible();
  await expect(issue).toBeVisible();
  await page.getByRole("button", { name: /Cycle 2 Upcoming/ }).click();
  await expect(page.getByText(/No issues in this cycle/)).toBeVisible();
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
  } finally {
    await owner.close();
  }
});
