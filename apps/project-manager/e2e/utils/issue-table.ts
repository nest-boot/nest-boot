import type { Page } from "@playwright/test";

export function issueRow(page: Page, number: number) {
  return page.getByRole("row").filter({
    has: page.getByText(`#${number}`, { exact: true }),
  });
}

export async function issueAction(page: Page, number: number, name: string) {
  await issueRow(page, number)
    .getByRole("button", { name: "Open row actions" })
    .click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}
