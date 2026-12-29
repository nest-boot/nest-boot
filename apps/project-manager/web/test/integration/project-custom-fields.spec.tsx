import { MockedProvider } from "@apollo/client/testing/react";
import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { AuthWorkspaceMemberProvider } from "@/app/_authenticated/workspaces/$workspaceSlug/contexts/auth-workspace-member-context";
import { SelectedWorkspaceProvider } from "@/app/_authenticated/workspaces/$workspaceSlug/contexts/selected-workspace-context";
import { ProjectForm } from "@/app/_authenticated/workspaces/$workspaceSlug/projects/components/project-form";
import { AbilityProvider } from "@/contexts/ability-context";
import {
  CreateFormCustomFieldsDocument,
  ProjectCreateDocument,
} from "@/gql/graphql";
import { createAbility } from "@/lib/ability";
import enProject from "../../../locales/en/project.json";
import { ensureTestI18n, renderWithRouter } from "./test-providers";
import type { CreateFormCustomFieldsQuery } from "@/gql/graphql";

type Field =
  CreateFormCustomFieldsQuery["customFieldDefinitions"]["edges"][number]["node"];

function definitions(
  after: string | null,
  endCursor: string | null,
  fields: Array<Field>,
) {
  return {
    request: {
      query: CreateFormCustomFieldsDocument,
      variables: { ownerType: "PROJECT", first: 50, after },
    },
    result: {
      data: {
        customFieldDefinitions: {
          edges: fields.map((node) => ({ node })),
          pageInfo: { hasNextPage: endCursor !== null, endCursor },
        },
      },
    },
  };
}

it("retries field discovery, validates paginated writable fields and submits their values", async () => {
  const i18n = await ensureTestI18n();
  i18n.addResourceBundle("en", "project", enProject);
  const text: Field = {
    id: "notes",
    name: "Notes",
    type: "TEXT",
    description: null,
    validations: { required: true },
    readRoles: null,
    writeRoles: null,
  };
  const first = definitions(null, "next", [
    text,
    { ...text, id: "private", name: "Private", writeRoles: ["ADMIN"] },
  ]);
  const second = definitions("next", null, [
    {
      ...text,
      id: "settings",
      name: "Settings",
      type: "JSON",
      validations: {},
    },
  ]);
  const saved = vi.fn().mockResolvedValue(undefined);
  const create = {
    request: {
      query: ProjectCreateDocument,
      variables: {
        input: {
          name: "Release",
          description: null,
          priority: null,
          customFields: [
            { definitionId: "notes", value: "Ship" },
            { definitionId: "settings", value: '{"ready":true}' },
          ],
        },
      },
    },
    result: { data: { projectCreate: { id: "created" } } },
  };
  await renderWithRouter(() => (
    <MockedProvider
      mocks={[
        { request: first.request, error: new Error("Unavailable") },
        first,
        second,
        create,
      ]}
    >
      <AbilityProvider
        ability={createAbility([
          {
            actions: ["read", "create"],
            subjects: ["Project"],
            inverted: false,
          },
        ])}
      >
        <SelectedWorkspaceProvider
          value={{
            id: "ws",
            slug: "current",
            name: "Current",
            language: "en",
            timezone: "UTC",
            workflowSettings: null,
            createdAt: "2026-11-01",
            updatedAt: "2026-11-01",
          }}
        >
          <AuthWorkspaceMemberProvider
            value={{
              id: "member",
              workspaceId: "ws",
              roles: ["MEMBER"],
              permissions: [],
              name: "Member",
              email: null,
              type: "USER",
              status: "ACTIVE",
            }}
          >
            <ProjectForm onCancel={() => {}} onSaved={saved} />
          </AuthWorkspaceMemberProvider>
        </SelectedWorkspaceProvider>
      </AbilityProvider>
    </MockedProvider>
  ));
  const submit = page.getByRole("button", { name: "Create", exact: true });
  await expect.element(page.getByRole("alert")).toBeVisible();
  await expect.element(submit).toBeDisabled();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect.element(page.getByLabelText("Settings")).toBeVisible();
  await expect.element(page.getByText("Private")).not.toBeInTheDocument();
  await page.getByLabelText("Name", { exact: true }).fill("Release");
  await page.getByLabelText("Notes").fill("Ship");
  await page.getByLabelText("Settings").fill("{");
  await submit.click();
  await expect
    .element(page.getByText("Enter a valid value for this field."))
    .toBeVisible();
  expect(saved).not.toHaveBeenCalled();
  await page.getByLabelText("Settings").fill('{"ready":true}');
  await submit.click();
  await expect.poll(() => saved.mock.calls).toEqual([["created"]]);
});
