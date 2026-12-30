import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import { clearListFilters } from "./utils/data-filter.js";

test("shows fixed view conditions without changing the URL or selection", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const { slug } = await createWorkspaceByApi(page, "View filters");
  const base = "/workspaces/" + slug;
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const tag = page.locator('[data-slot="data-filter-fixed-tag"]');
  const show = button("Show view filters");
  async function inspect(expected: string) {
    await expect(tag).toBeHidden();
    const url = page.url();
    await show.click();
    await expect(tag).toHaveText(expected);
    await expect(button("Reset view")).toBeHidden();
    await button("Hide view filters").click();
    await expect(tag).toBeHidden();
    expect(page.url()).toBe(url);
  }
  for (const resource of ["issues", "projects"]) {
    await page.goto(base + "/" + resource);
    await expect(button("View: Active")).toBeEnabled();
    await inspect("Archive status is Active");
    await button("View: Active").click();
    await page.getByRole("menuitemradio", { name: "Archived" }).click();
    await expect(button("View: Archived")).toBeEnabled();
    await inspect("Archive status is Archived");
    await show.click();
    const search = page.getByRole("combobox", { name: "Search " + resource });
    await search.fill("draft");
    await search.press("Enter");
    await expect(button("Reset view")).toBeVisible();
    await clearListFilters(page);
    await expect(search).toHaveValue("");
    await expect(tag).toHaveText("Archive status is Archived");
    await expect(button("Reset view")).toBeHidden();
    await button("View: Archived").click();
    await page.getByRole("menuitemradio", { name: "Trash" }).click();
    await expect(button("View: Trash")).toBeEnabled();
    await inspect("Archive status is Trash");
  }
  await page.goto(base + "/files");
  await expect(button("View: All")).toBeEnabled();
  await expect(show).toBeHidden();
  await page.goto(base + "/settings/triage");
  await page.getByRole("switch", { name: "Enable triage" }).click();
  await button("Save").click();
  await page.getByRole("link", { name: "Triage", exact: true }).click();
  const ready = page.getByRole("button", { name: /^View: Ready/ });
  await expect(ready).toBeEnabled();
  await inspect("Triage queue is Ready");
  await ready.click();
  await page.getByRole("menuitemradio", { name: /^Snoozed/ }).click();
  await expect(
    page.getByRole("button", { name: /^View: Snoozed/ }),
  ).toBeEnabled();
  await inspect("Triage queue is Snoozed");
});
