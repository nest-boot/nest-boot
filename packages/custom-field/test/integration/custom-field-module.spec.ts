import { EntityManager } from "@mikro-orm/core";
import { AuthContext } from "@nest-boot/auth";
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from "@nest-boot/graphql";
import type { DynamicModule } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getNamedType, isEnumType, isObjectType } from "graphql";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CUSTOM_FIELD_OWNERS } from "../../src/custom-field.module-definition.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import type { CustomFieldOwnerClass } from "../../src/types/custom-field-owner-class.type.js";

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
  return Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule, root, ...features],
  })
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
  ["forRoot", CustomFieldModule.forRoot({})],
  ["forRootAsync", CustomFieldModule.forRootAsync({ useFactory: () => ({}) })],
] as const)("collects both feature modules with %s", async (_, root) => {
  const app = await compile(
    root,
    CustomFieldModule.forFeature([Issue]),
    CustomFieldModule.forFeature([Project]),
  );
  try {
    const entities =
      app.get<ReadonlyMap<string, CustomFieldOwnerClass>>(CUSTOM_FIELD_OWNERS);
    expect(entities.size).toBe(2);
    expect(entities.get("Issue")).toBe(Issue);
    expect(entities.get("Project")).toBe(Project);
  } finally {
    await app.close();
  }
});

it("starts with an empty registry when the application imports no features", async () => {
  const app = await compile(CustomFieldModule);
  try {
    expect(app.get(CUSTOM_FIELD_OWNERS)).toEqual(new Map());
  } finally {
    await app.close();
  }
});

it("rejects the same owner across feature modules", async () => {
  await expect(
    compile(
      CustomFieldModule,
      CustomFieldModule.forFeature([Issue]),
      CustomFieldModule.forFeature([Issue]),
    ),
  ).rejects.toThrow("Duplicate custom field owner: Issue");
});

it("rejects different owner names with the same GraphQL enum value", async () => {
  class IssueLabel extends Owner {}
  class Issue_label extends Owner {}
  await expect(
    compile(
      CustomFieldModule,
      CustomFieldModule.forFeature([IssueLabel, Issue_label]),
    ),
  ).rejects.toThrow("Duplicate CustomFieldOwnerType enum value: ISSUE_LABEL");
});

it("builds independent enum definitions for two applications in one process", async () => {
  class IssueLabel extends Owner {}
  const issueApp = await compile(
    CustomFieldModule,
    CustomFieldModule.forFeature([Issue]),
  );
  const labelApp = await compile(
    CustomFieldModule,
    CustomFieldModule.forFeature([IssueLabel]),
  );
  try {
    for (const [app, name, value] of [
      [issueApp, "ISSUE", "Issue"],
      [labelApp, "ISSUE_LABEL", "IssueLabel"],
    ] as const) {
      const resolver = app.get(CustomFieldRootResolver);
      const schema = await app
        .get(GraphQLSchemaFactory)
        .create([resolver.constructor]);
      const type = schema.getType("CustomFieldOwnerType");
      assert(isEnumType(type));
      const definition = schema.getType("CustomFieldDefinition");
      assert(isObjectType(definition));
      expect(getNamedType(definition.getFields().ownerType.type)).toBe(type);
      expect(
        type.getValues().map((entry) => [entry.name, entry.value]),
      ).toEqual([[name, value]]);
    }
  } finally {
    await Promise.all([issueApp.close(), labelApp.close()]);
  }
});
