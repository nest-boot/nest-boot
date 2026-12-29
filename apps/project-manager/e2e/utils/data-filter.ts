import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export async function addListFilter(
  page: Page,
  field: string,
  option: string | RegExp | null,
) {
  await page
    .getByRole("combobox", { name: /^Search (issues|projects)$/ })
    .click();
  await page.getByRole("option", { name: field, exact: true }).click();
  if (option === null) {
    await page.getByRole("button", { name: "contains", exact: true }).click();
    await page.getByRole("menuitem", { name: "is empty", exact: true }).click();
  } else {
    await page.getByRole("option", { name: option, exact: true }).click();
  }
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: field, exact: true }),
  ).toBeHidden();
}

export async function clearListFilters(page: Page) {
  const bar = page.locator('[data-slot="data-filter"]');
  await bar
    .getByRole("combobox", { name: /^Search (issues|projects)$/ })
    .focus();
  await bar.getByRole("button", { name: "Clear filters", exact: true }).click();
}

export async function sortList(page: Page, field: string, direction?: string) {
  await page.getByRole("button", { name: /^(Sort|Display options)$/ }).click();
  await page.getByRole("radio", { name: field, exact: true }).click();
  if (direction)
    await page.getByRole("button", { name: direction, exact: true }).click();
  await page.keyboard.press("Escape");
}
