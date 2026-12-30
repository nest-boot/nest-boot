import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export async function openDatedCycleSetup(page: Page) {
  await page.getByRole("link", { name: "Cycle settings" }).click();
  await page.getByRole("switch", { name: "Enable cycles" }).click();
  await page.getByRole("combobox", { name: "Cycle start" }).click();
  await page.getByRole("option", { name: "Specific date" }).click();
}

export async function saveCycleSetup(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/workspaces\/[^/]+\/cycles$/);
}

export async function chooseScheduleOption(
  page: Page,
  name: string,
  option: string,
) {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
