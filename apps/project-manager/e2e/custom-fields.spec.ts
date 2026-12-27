import { expect, test } from "@playwright/test";

import { signInAsE2eAdministrator } from "./utils/auth";
import { graphqlRequest } from "./utils/graphql";
import { createWorkspaceByApi } from "./utils/workspace";
import type { Page } from "@playwright/test";

async function defineField(
  page: Page,
  workspace: string,
  ownerType: string,
  type: string,
) {
  await graphqlRequest(
    page.request,
    `mutation($input: CustomFieldDefinitionCreateInput!) {
      customFieldDefinitionCreate(input: $input) { id }
    }`,
    {
      input: {
        ownerType,
        key: "required_field",
        name: "Required field",
        type,
        validations: { required: true },
      },
    },
    { "x-workspace": workspace },
  );
}

test("creates issues and projects with required workspace field values", async ({
  page,
}) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "Custom fields");
  const context = { "x-workspace": workspace.slug };
  await defineField(page, workspace.slug, "ISSUE", "INTEGER");
  await defineField(page, workspace.slug, "PROJECT", "BOOLEAN");

  await graphqlRequest(
    page.request,
    `mutation {
    estimates: customFieldDefinitionCreate(input: {ownerType: ISSUE, name: "Estimates", key: "estimates", type: INTEGER_LIST, validations: {min: 1, max: 5}}) { id }
    code: customFieldDefinitionCreate(input: {ownerType: ISSUE, name: "Release code", key: "release_code", type: TEXT, validations: {regex: "^R[0-9]+$"}}) { id }
    customFieldDefinitionCreate(input: {ownerType: ISSUE, name: "Read only field", key: "read_only", type: TEXT, writeRoles: []}) { id }
  }`,
    {},
    context,
  );

  let failedSecondPage = false;
  await page.route("**/api/graphql", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.operationName !== "CreateFormCustomFields")
      return route.continue();
    if (body.variables.after && !failedSecondPage) {
      failedSecondPage = true;
      return route.fulfill({
        json: { errors: [{ message: "Page unavailable" }] },
      });
    }
    // Exercise the real cursor traversal with the small set of fixture fields.
    await route.continue({
      postData: JSON.stringify({
        ...body,
        variables: { ...body.variables, first: 1 },
      }),
    });
  });
  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Issue with zero");
  await expect(
    page.getByRole("button", { name: "Create", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByLabel("Required field")).toBeVisible();
  await expect(page.getByLabel("Read only field", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByLabel("Required field")).toBeFocused();
  await page.getByLabel("Required field").fill("0");
  const estimates = page.getByLabel("Estimates", { exact: true });
  const code = page.getByLabel("Release code", { exact: true });
  await estimates.fill("2\n6");
  await code.fill("bad");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(estimates).toHaveAccessibleDescription(
    "Each number must be at most 5.",
  );
  await expect(code).toHaveAccessibleDescription(
    "Enter a value matching ^R[0-9]+$.",
  );
  await estimates.fill("0");
  await expect(estimates).toHaveAccessibleDescription(
    "Each number must be at least 1.",
  );
  await estimates.fill("1\n5");
  await code.fill("R7");
  await expect(code).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByText("Issue with zero", { exact: true }),
  ).toBeVisible();

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await page.getByLabel("项目名称", { exact: true }).fill("Project with false");
  await page.getByRole("combobox", { name: "Required field" }).click();
  await page.getByRole("option", { name: "否", exact: true }).click();
  await page.getByRole("button", { name: "创建", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Project with false" }),
  ).toBeVisible();
  const data = await graphqlRequest(
    page.request,
    `{
    issues(first: 1) { edges { node { customField(key:"required_field") { jsonValue } } } }
    projects(first: 1) { edges { node { customField(key:"required_field") { jsonValue } } } }
  }`,
    {},
    context,
  );
  expect(data).toEqual({
    issues: { edges: [{ node: { customField: { jsonValue: 0 } } }] },
    projects: { edges: [{ node: { customField: { jsonValue: false } } }] },
  });
});
