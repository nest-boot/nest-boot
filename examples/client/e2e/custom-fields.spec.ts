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
  const { createCustomFieldDefinition } = await graphqlRequest<{
    createCustomFieldDefinition: { id: string };
  }>(
    page.request,
    `mutation($input: CreateCustomFieldDefinitionInput!) {
      createCustomFieldDefinition(input: $input) { id }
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
  return createCustomFieldDefinition.id;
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
    createCustomFieldDefinition(input: {ownerType: ISSUE, name: "Read only field", key: "read_only", type: TEXT, writeRoles: []}) { id }
  }`,
    {},
    context,
  );

  await page.goto(`/workspaces/${workspace.slug}/issues`);
  await page.getByRole("button", { name: "New issue", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Issue with zero");
  await expect(page.getByLabel("Required field")).toBeVisible();
  await expect(page.getByLabel("Read only field", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Required field")).toBeFocused();
  await page.getByLabel("Required field").fill("0");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Issue with zero", { exact: true }),
  ).toBeVisible();

  await page.evaluate(() => localStorage.setItem("i18nextLng", "zh"));
  await page.goto(`/workspaces/${workspace.slug}/projects`);
  await page.getByRole("button", { name: "新建项目" }).click();
  await page.getByLabel("项目名称", { exact: true }).fill("Project with false");
  await page.getByRole("combobox", { name: "Required field" }).click();
  await page.getByRole("option", { name: "否", exact: true }).click();
  await page.getByRole("button", { name: "创建项目", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Project with false" }),
  ).toBeVisible();
  const data = await graphqlRequest(
    page.request,
    `{
    issues(first: 1) { edges { node { customField(key:"required_field") { value } } } }
    projects(first: 1) { edges { node { customField(key:"required_field") { value } } } }
  }`,
    {},
    context,
  );
  expect(data).toEqual({
    issues: { edges: [{ node: { customField: { value: 0 } } }] },
    projects: { edges: [{ node: { customField: { value: false } } }] },
  });
});

test("submits File fields with the promoted upload URL", async ({ page }) => {
  await signInAsE2eAdministrator(page);
  const workspace = await createWorkspaceByApi(page, "File fields");
  const id = await defineField(page, workspace.slug, "FILE", "TEXT");
  await page.goto(`/workspaces/${workspace.slug}/files`);
  await page.getByRole("button", { name: "Upload file" }).click();
  // Browser CI runs without object storage. Exercise the form and both upload stages.
  const url = new URL("/test-upload", page.url()).href;
  const resourceUrl = url + "/preview";
  await page.route(url, (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/graphql", async (route) => {
    const operation = route.request().postDataJSON()?.operationName;
    if (operation === "RequestTemporaryUpload") {
      await route.fulfill({
        json: {
          data: {
            createTemporaryFileUploadUrls: [{ url, resourceUrl, fields: [] }],
          },
        },
      });
    } else if (operation === "SaveWorkspaceFile") {
      await route.fulfill({
        json: { data: { createFile: { id: "test-file" } } },
      });
    } else await route.continue();
  });
  await page.getByLabel("Select file").setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("sample"),
  });
  await page.getByLabel("Required field").fill("Design");
  const request = page.waitForRequest(
    (r) =>
      r.method() === "POST" &&
      r.url().endsWith("/api/graphql") &&
      r.postDataJSON()?.operationName === "SaveWorkspaceFile",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await request).postDataJSON().variables.input).toMatchObject({
    originalSource: resourceUrl,
    customFields: [{ definitionId: id, value: "Design" }],
  });
});
