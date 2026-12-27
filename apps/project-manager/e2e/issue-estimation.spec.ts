import { expect, test } from "@playwright/test";
import { issueAction } from "./utils/issue-table.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";

test("keeps zero distinct from no estimate and renders extended T-shirt sizes", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Estimate options");
  const url = `/workspaces/${workspace.slug}`;
  await page.goto(url + "/issues");
  const create = page.getByRole("button", { name: "Create", exact: true });
  const estimate = page.getByRole("combobox", {
    name: "Estimate",
    exact: true,
  });
  await create.click();
  await expect(page.getByLabel("Title", { exact: true })).toBeVisible();
  await expect(estimate).toHaveCount(0);
  await page.goto(url + "/settings/estimates");
  await page.getByRole("combobox", { name: "Estimation scale" }).click();
  await page.getByRole("option", { name: /T-shirt/ }).click();
  for (const name of [
    "Add two larger estimates",
    "Allow zero-point estimates",
    "Count unestimated issues as one point",
  ]) {
    await page.getByRole("switch", { name }).click();
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Estimate settings saved")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("switch", { name: "Count unestimated issues as one point" }),
  ).not.toBeChecked();
  await page.goto(url + "/issues");
  await create.click();
  await page.getByLabel("Title", { exact: true }).fill("Sized work");
  await estimate.click();
  await expect(
    page.getByRole("option", { name: "0 pts", exact: true }),
  ).toBeVisible();
  await page.getByRole("option", { name: "XXXL", exact: true }).click();
  const save = page.getByRole("button", { name: "Save", exact: true });
  await create.click();
  await expect(estimate).toHaveCount(0);
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Sized work" })
      .getByText("XXXL", { exact: true }),
  ).toBeVisible();
  await issueAction(page, 1, "Edit #1");
  await estimate.click();
  await page.getByRole("option", { name: "0 pts", exact: true }).click();
  const update = page.waitForRequest(
    (req) =>
      req.method() === "POST" &&
      req.url().endsWith("/api/graphql") &&
      req.postDataJSON().operationName === "IssueUpdate",
  );
  await save.click();
  const { variables } = (await update).postDataJSON();
  expect(variables.input).not.toHaveProperty("statusId");
  expect(variables.input).not.toHaveProperty("cycleId");
  await expect(estimate).toHaveCount(0);
  await expect(page.getByText("0 pts", { exact: true })).toBeVisible();
  await page.goto(url + "/settings/estimates");
  await page
    .getByRole("switch", { name: "Allow zero-point estimates" })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Estimate settings saved")).toBeVisible();
  await page.goto(url + "/issues");
  await expect(page.getByText("0 pts", { exact: true })).toBeVisible();
  await issueAction(page, 1, "Edit #1");
  await expect(page.getByText(/outside the current scale/)).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill("Updated size");
  await save.click();
  await expect(estimate).toHaveCount(0);
  await expect(page.getByText("XS", { exact: true })).toBeVisible();
});
