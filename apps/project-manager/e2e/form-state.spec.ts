import { expect, test } from "@playwright/test";

import {
  registerUserByApi,
  signInAsE2eAdministrator,
  testPassword,
} from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { uniqueSeed } from "./utils/unique";

test("validates login fields and retries unchanged values after a server failure", async ({
  page,
}) => {
  let attempts = 0;
  let release: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/graphql", async (route) => {
    if (!route.request().postData()?.includes("authSignInFromLoginForm"))
      return route.continue();
    attempts++;
    if (attempts === 1) await pending;
    await route.fulfill({
      json: { errors: [{ message: "Temporary sign-in failure" }] },
    });
  });
  await page.goto("/auth/login");
  const submit = page.getByRole("button", {
    name: /^(Loading )?(Sign in|Create account)$/,
  });
  const email = page.getByLabel("Email", { exact: true });
  const password = page.getByLabel("Password", { exact: true });
  await submit.click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(password).toHaveAttribute("aria-invalid", "true");
  expect(attempts).toBe(0);

  await email.fill("form-retry@example.com");
  await password.fill(testPassword);
  await password.press("Enter");
  await expect.poll(() => attempts).toBe(1);
  await expect(submit).toBeDisabled();
  await password.press("Enter");
  expect(attempts).toBe(1);
  release?.();
  await expect(
    page.locator("form").getByText("Temporary sign-in failure"),
  ).toBeVisible();
  await expect(submit).toBeEnabled();
  await expect(email).toHaveValue("form-retry@example.com");
  await expect(password).toHaveValue(testPassword);
  await submit.click();
  await expect.poll(() => attempts).toBe(2);
  await expect(submit).toBeEnabled();
});

test("validates matching passwords before submitting a reset and recovers from rejection", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/api/graphql", async (route) => {
    if (
      !route
        .request()
        .postData()
        ?.includes("authPasswordResetFromResetPassword")
    )
      return route.continue();
    attempts++;
    await route.fulfill({
      json:
        attempts === 1
          ? { errors: [{ message: "Temporary password reset failure" }] }
          : { data: { authPasswordReset: true } },
    });
  });
  await page.goto("/auth/reset-password?token=form-regression-token");
  await page.getByLabel("New password", { exact: true }).fill(testPassword);
  const confirm = page.getByLabel("Confirm new password", { exact: true });
  await confirm.fill("a-different-password");
  await confirm.press("Enter");
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("The passwords do not match")).toBeVisible();
  expect(attempts).toBe(0);

  await confirm.fill(testPassword);
  await confirm.press("Enter");
  await expect(
    page.locator("form").getByText("Temporary password reset failure"),
  ).toBeVisible();
  await expect(confirm).toHaveValue(testPassword);
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByText("Your password has been reset")).toBeVisible();
  expect(attempts).toBe(2);
});

test("submits administrator forms with Enter and preserves drafts in other cards", async ({
  page,
}) => {
  const email = `${uniqueSeed("admin-form")}@example.com`;
  await signInAsE2eAdministrator(page);
  await page.goto("/admin/users");
  await page.getByRole("link", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users\/create$/);
  await page.reload();
  const createPage = page.locator('[data-slot="page"]').filter({
    has: page.getByRole("heading", { name: "Create user", exact: true }),
  });
  await expect(createPage).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const breadcrumbs = createPage.getByRole("navigation", {
    name: "Breadcrumbs",
  });
  await expect(breadcrumbs.getByRole("link")).toHaveCount(1);
  await breadcrumbs.getByRole("link", { name: "Users", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users(?:\?.*)?$/);
  await page.goto("/admin/users/create");
  let attempts = 0;
  await page.route("**/api/graphql", async (route) => {
    if (!route.request().postData()?.includes("userCreateFromCreateUserRoute"))
      return route.continue();
    attempts++;
    if (attempts === 1)
      return route.fulfill({
        json: { errors: [{ message: "Temporary creation failure" }] },
      });
    return route.continue();
  });
  await page.getByRole("button", { name: "Create user", exact: true }).click();
  await expect(
    createPage.getByText("Name is required", { exact: true }),
  ).toBeVisible();
  expect(attempts).toBe(0);
  await createPage.getByLabel("Name", { exact: true }).fill("Form target");
  await createPage.getByLabel("Email", { exact: true }).fill(email);
  const password = createPage.getByLabel("Temporary password");
  await password.fill(testPassword);
  await password.press("Enter");
  await expect(
    createPage.getByText("Temporary creation failure", { exact: true }),
  ).toBeVisible();
  await expect(password).toHaveValue(testPassword);
  await expect(createPage.getByLabel("Email", { exact: true })).toHaveValue(
    email,
  );
  const created = page.waitForResponse(
    (response) =>
      response
        .request()
        .postData()
        ?.includes("userCreateFromCreateUserRoute") === true,
  );
  await page.getByRole("button", { name: "Create user", exact: true }).click();
  const result = await (await created).json();
  expect(result.errors).toBeUndefined();
  const id = result.data.userCreate.id;
  await expect(page).toHaveURL(/\/admin\/users(?:\?.*)?$/);
  await expect(page.getByRole("row").filter({ hasText: email })).toBeVisible();
  expect(attempts).toBe(2);

  await page.goto(`/admin/users/${id}`);
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue("Form target");
  await name.fill("Unsaved profile draft");
  await page.getByRole("checkbox", { name: "Admin", exact: true }).check();
  const rolesSaved = page.waitForResponse(
    (response) =>
      response.request().postData()?.includes("userRolesSetFromUserRoute") ===
      true,
  );
  await page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText("Roles", { exact: true }) })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await rolesSaved;
  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ has: page.getByText("Roles", { exact: true }) })
      .getByRole("button", { name: "Save", exact: true }),
  ).toBeEnabled();
  await expect(name).toHaveValue("Unsaved profile draft");
  await expect(
    page.getByRole("heading", { name: "Form target", exact: true }),
  ).toBeVisible();

  await name.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Unsaved profile draft", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Unsaved profile draft");
  await expect(
    page.getByRole("checkbox", { name: "Admin", exact: true }),
  ).toBeChecked();
});

test("cancels account deletion without losing input and retries after a failed password", async ({
  page,
}) => {
  await registerUserByApi(page.request, {
    email: `${uniqueSeed("delete-form")}@example.com`,
    name: "Delete form user",
  });
  await page.goto("/user/security");
  const card = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText("Delete account", { exact: true }) });
  const password = card.getByLabel("Current password");
  const submit = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByText("Delete account", { exact: true }) })
    .getByRole("button", { name: "Delete account", exact: true });
  await password.fill("incorrect-password");
  await password.press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(submit).toBeEnabled();
  await expect(password).toHaveValue("incorrect-password");
  await submit.click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete account", exact: true })
    .click();
  await expect(card.getByRole("alert")).toBeVisible();
  await expect(submit).toBeEnabled();
  await expect(password).toHaveValue("incorrect-password");
  const { currentUser } = await graphqlRequest<{ currentUser: { id: string } }>(
    page.request,
    "query { currentUser { id } }",
  );
  expect(currentUser.id).toBeTruthy();

  await password.fill(testPassword);
  await submit.click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/auth\/login(?:\?.*)?$/);
});
