import { expect, test } from "@playwright/test";

import { registerUser } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";

test("sets regional preferences in the user and workspace forms", async ({
  page,
}) => {
  await registerUser(page, {
    name: "Regional settings",
    email: `regional-${crypto.randomUUID()}@example.com`,
  });
  const workspace = await createWorkspaceByApi(page, "Regional settings");
  await page.goto("/user/profile");
  await expect(
    page.getByRole("combobox", { name: "Language", exact: true }),
  ).toContainText("English");
  await page.getByRole("combobox", { name: "Language", exact: true }).click();
  await page.getByRole("option", { name: "日本語", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(async () =>
      graphqlRequest(
        page.request,
        "query { currentUser { language timezone } }",
      ),
    )
    .toEqual({ currentUser: { language: "ja", timezone: "UTC" } });

  await page.goto(`/workspaces/${workspace.slug}/settings/general`);
  await expect(
    page.getByRole("combobox", { name: "Time zone" }),
  ).toHaveAccessibleDescription(/Cycle start and end dates/);
  await expect(page.locator("#slug")).toHaveAccessibleDescription(
    /shared links/,
  );
  await expect(page.getByRole("combobox", { name: "Time zone" })).toContainText(
    "UTC",
  );
  await page.setViewportSize({ width: 320, height: 844 });
  const timezone = page.getByRole("combobox", { name: "Time zone" });
  await timezone.click();
  const longName = "America/Argentina/Rio_Gallegos";
  const option = page.getByRole("option", { name: longName, exact: true });
  await expect(option).toBeVisible();
  expect(await option.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await option.click();
  await expect(timezone).toContainText(longName);
  const selected = timezone.getByText(longName, { exact: true });
  const hint = timezone.getByText(/Cycle start and end dates/);
  await expect(hint).toBeVisible();
  const top = () =>
    selected.evaluate((element) => element.getBoundingClientRect().top);
  const bottom = () =>
    hint.evaluate((element) => element.getBoundingClientRect().bottom);
  expect(await top()).toBeGreaterThanOrEqual(await bottom());
  await page.setViewportSize({ width: 1280, height: 844 });
  expect(await top()).toBeLessThan(await bottom());
  await page.setViewportSize({ width: 320, height: 844 });
  expect(
    await page
      .getByRole("main")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await timezone.click();
  await page
    .getByRole("option", { name: "Asia/Singapore", exact: true })
    .click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(async () =>
      graphqlRequest(
        page.request,
        "query { currentWorkspace { language timezone } }",
        {},
        { "x-workspace": workspace.slug },
      ),
    )
    .toEqual({
      currentWorkspace: { language: "en", timezone: "Asia/Singapore" },
    });
});

for (const scope of ["profile", "workspace"] as const) {
  test(`${scope} saves and discards both cards together`, async ({ page }) => {
    const original = "Original name";
    await registerUser(page, {
      name: original,
      email: `regional-${crypto.randomUUID()}@example.com`,
    });
    const workspace =
      scope === "workspace"
        ? await createWorkspaceByApi(page, original)
        : undefined;
    const formId = workspace ? "workspace-settings-form" : "user-profile-form";
    const operation = workspace
      ? "workspaceUpdateFromSettingsRoute"
      : "currentUserUpdateFromUserRoute";
    const writes: Array<unknown> = [];
    page.on("request", (request) => {
      if (
        request.url().endsWith("/api/graphql") &&
        request.method() === "POST"
      ) {
        const data = request.postDataJSON();
        if (data.operationName === operation) writes.push(data.variables.input);
      }
    });
    await page.goto(
      workspace
        ? `/workspaces/${workspace.slug}/settings/general`
        : "/user/profile",
    );
    const form = page.locator("#" + formId);
    const cards = form.locator('[data-slot="card"]');
    await expect(cards).toHaveCount(2);
    await expect(cards.locator('[data-slot="card"]')).toHaveCount(0);
    await expect(
      form.getByRole("heading", { name: "Language and time zone" }),
    ).toBeVisible();
    const name = cards.first().getByLabel("Name", { exact: true });
    const language = cards
      .last()
      .getByRole("combobox", { name: "Language", exact: true });
    const bar = page.getByRole("region", { name: "Unsaved changes" });
    for (const action of ["Discard", "Save"]) {
      await name.fill("New name");
      await language.click();
      await page.getByRole("option", { name: "日本語", exact: true }).click();
      await expect(bar).toHaveCount(1);
      await expect(
        bar.getByRole("button", { name: "Save", exact: true }),
      ).toHaveAttribute("form", formId);
      await bar.getByRole("button", { name: action, exact: true }).click();
      await expect(bar).toHaveCount(0);
      if (action === "Discard") {
        await expect(name).toHaveValue(original);
        await expect(language).toContainText("English");
        expect(writes).toEqual([]);
      }
    }
    expect(writes).toEqual([{ name: "New name", language: "ja" }]);
    await page.reload();
    await expect(name).toHaveValue("New name");
    await expect(language).toContainText("日本語");
  });
}
