import { expect, test } from "@playwright/test";
import { signInAsE2eAdministrator } from "./utils/auth.js";
import { createWorkspaceByApi } from "./utils/workspace.js";
import { addListFilter } from "./utils/data-filter.js";

test("Backspace edits the last visible filter first and removes the whole active condition", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const { slug } = await createWorkspaceByApi(page, "Keyboard filters");
  await page.goto("/workspaces/" + slug + "/issues");
  const search = page.getByRole("combobox", { name: "Search issues" });
  const press = (key: string) => page.keyboard.press(key);
  const status = page.getByRole("button", {
    name: /^Status contains In progress/,
  });
  const priority = page.getByRole("button", {
    name: /^Priority contains Urgent/,
  });
  const editor = page.getByRole("dialog", { name: "Priority" });
  await page.getByRole("button", { name: "Show view filters" }).click();
  const fixed = page.locator('[data-slot="data-filter-fixed-tag"]');
  await expect(fixed).toBeVisible();
  await addListFilter(page, "Status", "In progress");
  await search.click();
  await page.getByRole("option", { name: "Priority", exact: true }).click();
  for (const name of ["Urgent", "High"])
    await page.getByRole("option", { name, exact: true }).click();
  await press("Escape");
  await expect(editor).toBeHidden();
  await expect(priority).toContainText("High");
  const original = page.url();
  await search.click();
  await press("Delete");
  await expect(editor).toBeHidden();
  await search.fill("a");
  await page.keyboard.down("Backspace");
  await page.keyboard.down("Backspace");
  await page.keyboard.up("Backspace");
  await expect(search).toHaveValue("");
  await expect(editor).toBeHidden();
  await press("Backspace");
  await expect(editor).toBeVisible();
  expect(page.url()).toBe(original);
  await press("Escape");
  await expect(editor).toBeHidden();
  await expect(priority).toBeVisible();
  await search.click();
  await press("Backspace");
  await expect(editor).toBeVisible();
  await press("Backspace");
  await expect(editor).toBeHidden();
  await expect(search).toBeFocused();
  await expect(priority).toBeHidden();
  await expect(status).toBeVisible();
  await expect(page).not.toHaveURL(/priority/);
  await status.click();
  const dialog = page.getByRole("dialog", { name: "Status" });
  await expect(dialog).toBeVisible();
  const optionSearch = dialog.getByRole("combobox");
  await optionSearch.fill("ab");
  await press("Backspace");
  await expect(optionSearch).toHaveValue("a");
  await dialog.getByRole("button", { name: "contains" }).press("Escape");
  await expect(dialog).toBeHidden();
  await status.click();
  await expect(dialog).toBeVisible();
  await press("Backspace");
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();
  await press("Backspace");
  await expect(fixed).toHaveText("Archive status is Active");
  await expect(page.getByRole("button", { name: "Reset view" })).toBeHidden();
});
