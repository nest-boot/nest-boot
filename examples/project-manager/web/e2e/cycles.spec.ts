import { expect, test } from "@playwright/test";

import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";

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
