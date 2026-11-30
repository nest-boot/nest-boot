import { EntityManager } from "@mikro-orm/core";
import * as auth from "@nest-boot/auth";
import { AuthAbility, AuthContext, Workspace } from "@nest-boot/auth";
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from "@nest-boot/graphql";
import type { DynamicModule } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getNamedType, isEnumType, isObjectType } from "graphql";

import { CUSTOM_FIELD_OWNERS } from "../../src/custom-field.constants.js";
import { CustomFieldModule } from "../../src/custom-field.module.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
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

it("reads values only for the permitted owner, workspace and field", async () => {
  const workspace = new Workspace();
  const issue = Object.assign(new Issue(), {
    id: "allowed",
    workspace,
    customFields: {},
  });
  const ability = new AuthAbility([
    { action: "read", subject: Issue, conditions: { id: "allowed" } },
  ]);
  const authorization = vi
    .spyOn(auth, "authorize")
    .mockImplementation(ability.authorize.bind(ability));
  const app = await compile(
    CustomFieldModule,
    CustomFieldModule.forFeature([Issue]),
  );
  try {
    const em = app.get(EntityManager);
    const find = vi.fn().mockResolvedValue([]);
    Object.assign(em, { find });
    Object.assign(app.get(AuthContext), { authWorkspace: workspace });
    const service = app.get(CustomFieldService);
    await expect(service.read(issue, ["size"])).resolves.toEqual([null]);
    issue.id = "denied";
    await expect(service.read(issue, ["size"])).rejects.toMatchObject({
      status: 403,
    });
    issue.id = "allowed";
    ability.update([{ action: "read", subject: Issue, fields: ["title"] }]);
    await expect(service.read(issue, ["size"])).rejects.toMatchObject({
      status: 403,
    });
    ability.update([{ action: "read", subject: Issue }]);
    Object.assign(issue, { workspace: new Workspace() });
    await expect(service.read(issue, ["size"])).rejects.toMatchObject({
      status: 403,
    });
    expect(find).toHaveBeenCalledTimes(1);
  } finally {
    authorization.mockRestore();
    await app.close();
  }
});
