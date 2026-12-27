import { expect, test } from "@playwright/test";
import { sortList } from "./utils/data-filter.js";

import { signInAsE2eAdministrator } from "./utils/auth";
import { createWorkspaceByApi } from "./utils/workspace";

test("reviews inbound issues in the workspace triage inbox", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Triage workspace");
  const base = `/workspaces/${workspace.slug}`;
  await page.goto(base);
  await page.getByRole("link", { name: "Triage", exact: true }).click();
  const section = page.locator(
    '[data-slot="page-layout"] > [data-slot="page-layout-section"]',
  );
  await section.getByRole("button", { name: "Enable triage" }).click();

  async function submit(title: string) {
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    await page.getByRole("button", { name: "Send to triage" }).click();
    const item = section.getByRole("row").filter({ hasText: title });
    await expect(item).toBeVisible();
    return item;
  }

  const original = await submit("Login fails on mobile");
  await expect(page.locator('[data-slot="page-primary-action"]')).toHaveText(
    "Create",
  );
  await sortList(page, "Issue number", "Descending");
  await expect(original).toBeVisible();
  const search = page.getByLabel("Search issues", { exact: true });
  await search.fill("unrelated");
  await search.press("Enter");
  await expect(page.getByRole("button", { name: "Ready (0)" })).toBeVisible();
  await search.clear();
  await search.press("Enter");
  await expect(original).toBeVisible();
  await original.getByRole("button", { name: "Snooze" }).click();
  await original
    .getByLabel("Snooze until (local time)")
    .fill("2099-03-01T09:00");
  await original.getByRole("button", { name: "Save", exact: true }).click();
  await expect(original).toHaveCount(0);
  await page.getByRole("button", { name: "Snoozed (1)" }).click();
  await expect(original.locator("time")).toHaveAttribute(
    "datetime",
    "2099-03-01T09:00:00.000Z",
  );
  await original.getByRole("button", { name: "Unsnooze" }).click();
  await page.getByRole("button", { name: "Ready (1)" }).click();
  await original.getByRole("button", { name: "Accept" }).click();
  await expect(original).toHaveCount(0);

  const copy = await submit("Same login problem");
  await copy.getByRole("button", { name: "Mark as duplicate" }).click();
  await copy.getByRole("combobox", { name: "Target issue" }).click();
  await page.getByRole("option", { name: /Login fails on mobile/ }).click();
  await copy
    .getByRole("button", { name: "Mark as duplicate", exact: true })
    .click();
  await expect(copy).toHaveCount(0);

  const other = await submit("Unrelated feedback");
  await other.getByRole("link").click();
  const review = page.getByRole("region", { name: "Triage" });
  await review.getByRole("button", { name: "Decline" }).click();
  await expect(review).toHaveCount(0);
  await expect(
    page.getByRole("definition").filter({ hasText: "Canceled" }),
  ).toBeVisible();
  await page.goto(`${base}/issues`);
  await expect(original).toContainText("Backlog");
  await expect(copy).toContainText("Duplicate");
  await expect(other).toContainText("Canceled");

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(`${base}/triage`);
  await expect(
    page.getByRole("heading", { name: "分诊", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("暂无待分诊的任务。")).toBeVisible();
});
