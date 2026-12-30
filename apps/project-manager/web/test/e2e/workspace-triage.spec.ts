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
  await page.goto(base + "/settings/triage");
  const inbox = page.getByRole("link", { name: "Triage", exact: true });
  await expect(inbox).toHaveCount(0);
  await expect(
    page.getByRole("switch", { name: "Require a priority to accept issues" }),
  ).toBeDisabled();
  await page.getByRole("switch", { name: "Enable triage" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await inbox.click();
  const section = page.locator(
    '[data-slot="page-layout"] > [data-slot="page-layout-section"]',
  );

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
  await expect(
    page.getByRole("button", { name: "View: Ready (0)" }),
  ).toBeVisible();
  await search.clear();
  await search.press("Enter");
  await expect(original).toBeVisible();
  await original.getByRole("button", { name: "Snooze" }).click();
  await original
    .getByLabel("Snooze until (local time)")
    .fill("2099-03-01T09:00");
  await original.getByRole("button", { name: "Save", exact: true }).click();
  await expect(original).toHaveCount(0);
  await page.getByRole("button", { name: "View: Ready (0)" }).click();
  await page.getByRole("menuitemradio", { name: "Snoozed (1)" }).click();
  await expect(original.locator("time")).toHaveAttribute(
    "datetime",
    "2099-03-01T09:00:00.000Z",
  );
  await original.getByRole("button", { name: "Unsnooze" }).click();
  await page.getByRole("button", { name: "View: Snoozed (0)" }).click();
  await page.getByRole("menuitemradio", { name: "Ready (1)" }).click();
  await original.getByRole("button", { name: "Accept" }).click();
  await expect(original).toHaveCount(0);

  const copy = await submit("Same login problem");
  await copy.getByRole("button", { name: "Mark as duplicate" }).click();
  const duplicate = page.getByRole("dialog", { name: "Mark as duplicate" });
  await duplicate.getByRole("radio", { name: /Login fails on mobile/ }).click();
  await duplicate.getByRole("button", { name: "Mark as duplicate" }).click();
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

test("turns triage off and back on without losing reports or priority rules", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const { slug } = await createWorkspaceByApi(page, "Optional triage");
  const base = "/workspaces/" + slug;
  const settings = base + "/settings/triage";
  const toggle = page.getByRole("switch", { name: "Enable triage" });
  const priority = page.getByRole("switch", {
    name: "Require a priority to accept issues",
  });
  const inbox = page.getByRole("link", { name: "Triage", exact: true });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto(settings);
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await priority.click();
  await button("Save").click();
  await inbox.click();
  await button("Create").click();
  await page.getByLabel("Title", { exact: true }).fill("Lost access");
  await button("Send to triage").click();
  const report = page.getByRole("row").filter({ hasText: "Lost access" });
  await expect(report).toBeVisible();
  await page.goto(settings);
  await toggle.click();
  await expect(priority).toBeDisabled();
  await expect(page.getByText(/Turning off triage hides/)).toBeVisible();
  await button("Save").click();
  await expect(inbox).toHaveCount(0);
  await page.goto(base + "/issues");
  await button("Create").click();
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  await expect(status).toContainText("Backlog");
  await status.click();
  await expect(
    page.getByRole("option", { name: "Triage", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto(base + "/triage");
  await expect(
    page.getByText("Triage is off for this workspace."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Triage settings" }).click();
  await expect(priority).toBeChecked();
  await toggle.click();
  await button("Save").click();
  await inbox.click();
  await expect(report).toBeVisible();
  const accept = report.getByRole("button", { name: "Accept" });
  await accept.click();
  await expect(accept).toBeDisabled();
  await report.getByRole("combobox", { name: "Priority" }).click();
  await page.getByRole("option", { name: "Urgent" }).click();
  await accept.click();
  await expect(report).toHaveCount(0);
  await page.goto(base + "/issues");
  await expect(report).toContainText("Backlog");
});
