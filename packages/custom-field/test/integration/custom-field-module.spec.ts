import { EntityManager } from "@mikro-orm/core";
import { AuthContext } from "@nest-boot/auth";
import type { DynamicModule } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import {
  CUSTOM_FIELD_ENTITIES,
  type CustomFieldOwner,
  type CustomFieldRegistration,
} from "../../src/custom-field.registry.js";

class Owner implements CustomFieldOwner {
  id!: string;
  workspace!: CustomFieldOwner["workspace"];
  customFields!: CustomFieldOwner["customFields"];
}
class Issue extends Owner {}
class Project extends Owner {}

/**
 * @param root - Static or dynamic root module under test.
 * @param features - Domain registrations in this application.
 * @returns A compiled application container.
 */
function compile(
  root: typeof CustomFieldModule | DynamicModule,
  ...features: DynamicModule[]
) {
  return Test.createTestingModule({ imports: [root, ...features] })
    .useMocker((token) => {
      if (token === EntityManager) {
        return { getRepository: vi.fn() };
      }
      if (token === AuthContext) {
        return {};
      }
    })
    .compile();
}

it.each([
  ["static import", CustomFieldModule],
  ["forRoot", CustomFieldModule.forRoot()],
] as const)("collects both feature modules with %s", async (_, root) => {
  const issue = { entity: Issue, beforeUpdate: vi.fn() };
  const project = { entity: Project };
  const app = await compile(
    root,
    CustomFieldModule.forFeature({ issue }),
    CustomFieldModule.forFeature({ project }),
  );
  try {
    const entities = app.get<ReadonlyMap<string, CustomFieldRegistration>>(
      CUSTOM_FIELD_ENTITIES,
    );
    expect(entities.size).toBe(2);
    expect(entities.get("issue")).toBe(issue);
    expect(entities.get("project")).toBe(project);
  } finally {
    await app.close();
  }
});

it("starts with an empty registry when the application imports no features", async () => {
  const app = await compile(CustomFieldModule);
  try {
    expect(app.get(CUSTOM_FIELD_ENTITIES)).toEqual(new Map());
  } finally {
    await app.close();
  }
});

it.each([
  [
    { issue: { entity: Project } },
    "Duplicate custom field resource key: issue",
  ],
  [{ alias: { entity: Issue } }, "Duplicate custom field entity: Issue"],
] as const)("rejects ambiguous feature registrations", async (other, error) => {
  await expect(
    compile(
      CustomFieldModule,
      CustomFieldModule.forFeature({ issue: { entity: Issue } }),
      CustomFieldModule.forFeature(other),
    ),
  ).rejects.toThrow(error);
});
