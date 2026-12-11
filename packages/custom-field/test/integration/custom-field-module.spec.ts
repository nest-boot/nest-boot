import { EntityManager } from "@mikro-orm/core";
import { AuthAbility, Workspace } from "@nest-boot/auth";
import {
  Args,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ID,
  InputType,
  Mutation,
  ObjectType,
  Resolver,
} from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";
import { isInputObjectType, isObjectType } from "graphql";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../../src/interfaces/has-custom-fields.interface.js";
import { CustomFieldOwnerResolver } from "../../src/resolvers/custom-field-owner.resolver.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import { mixinCustomFieldsInput } from "../../src/utils/mixin-custom-fields-input.util.js";
import { compileCustomFieldModule as compile } from "../custom-field-module.fixture.js";

class Owner implements CustomFieldOwner {
  id!: string;
  workspace!: CustomFieldOwner["workspace"];
  customFields!: CustomFieldOwner["customFields"];
}
@ObjectType({ implements: () => [HasCustomFields] })
class Issue extends Owner {
  @Field(() => ID) declare id: string;
}

@ObjectType({ implements: () => [HasCustomFields] })
class Project extends Owner {
  @Field(() => ID) declare id: string;
}

it("requires an owner across the application before registering the GraphQL enum", async () => {
  await expect(compile([CustomFieldModule])).rejects.toThrow(
    "Register at least one custom field owner with CustomFieldModule.forFeature([Owner])",
  );
});

it.each(["forRoot", "forRootAsync"] as const)(
  "shares services and resolvers across %s, static and feature imports",
  async (method) => {
    @Module({ imports: [CustomFieldModule] })
    class ConsumerModule {
      constructor(readonly customFieldService: CustomFieldService) {}
    }
    const root =
      method === "forRoot"
        ? CustomFieldModule.forRoot()
        : CustomFieldModule.forRootAsync({ useFactory: () => ({}) });
    const app = await compile([
      root,
      ConsumerModule,
      CustomFieldModule.forFeature([Issue]),
      CustomFieldModule.forFeature([Project]),
    ]);
    try {
      expect(app.get(ConsumerModule).customFieldService).toBe(
        app.get(CustomFieldService),
      );
      expect(app.get(CustomFieldOwnerResolver, { each: true })).toHaveLength(1);
      expect(app.get(CustomFieldRootResolver, { each: true })).toHaveLength(1);
    } finally {
      await app.close();
    }
  },
);

it.each(["reference", "deep-hash"] as const)(
  "detects duplicate owners across separate registrations with %s module IDs",
  async (moduleIdGeneratorAlgorithm) => {
    await expect(
      compile(
        [
          CustomFieldModule.forFeature([Issue]),
          CustomFieldModule.forFeature([Issue]),
        ],
        { moduleIdGeneratorAlgorithm },
      ),
    ).rejects.toThrow("Duplicate custom field owner: Issue");
  },
);

it("rejects duplicate owner classes", async () => {
  await expect(
    compile([CustomFieldModule.forFeature([Issue, Issue])]),
  ).rejects.toThrow("Duplicate custom field owner: Issue");
});

it("rejects different owner names with the same GraphQL enum value", async () => {
  class IssueLabel extends Owner {}
  class Issue_label extends Owner {}
  await expect(
    compile([CustomFieldModule.forFeature([IssueLabel, Issue_label])]),
  ).rejects.toThrow("Duplicate CustomFieldOwnerType enum value: ISSUE_LABEL");
});

it("checks the owner instance and workspace when reading field values", async () => {
  const workspace = new Workspace();
  const issue = Object.assign(new Issue(), {
    id: "allowed",
    workspace,
    customFields: {},
  });
  const ability = new AuthAbility([
    { action: "read", subject: Issue, conditions: { id: "allowed" } },
  ]);
  const app = await compile([CustomFieldModule.forFeature([Issue, Project])]);
  try {
    const em = app.get(EntityManager);
    const find = vi.fn().mockResolvedValue([]);
    Object.assign(em, { find });
    const service = app.get(CustomFieldService);
    await RequestContext.run(
      async () => {
        RequestContext.set(Workspace, workspace);
        RequestContext.set(AuthAbility, ability);
        await expect(service.read(issue, ["size"])).resolves.toEqual([null]);
        issue.id = "denied";
        await expect(service.read(issue, ["size"])).rejects.toMatchObject({
          status: 403,
        });
        issue.id = "allowed";
        ability.update([{ action: "read", subject: Issue, fields: ["title"] }]);
        await expect(service.read(issue, ["size"])).resolves.toEqual([null]);
        ability.update([{ action: "read", subject: Issue }]);
        Object.assign(issue, { workspace: new Workspace() });
        await expect(service.read(issue, ["size"])).rejects.toMatchObject({
          status: 403,
        });
      },
      { type: "test" },
    );
    expect(find).toHaveBeenCalledTimes(2);
  } finally {
    await app.close();
  }
});

it("batches field keys within each manager, workspace and resource type", async () => {
  const app = await compile([CustomFieldModule.forFeature([Issue, Project])]);
  const ability = new AuthAbility([{ action: "read", subject: "all" }]);
  const authorization = vi.spyOn(ability, "authorize");
  try {
    const service = app.get(CustomFieldService);
    const alpha = new Workspace();
    const beta = new Workspace();
    const issueDefinition = { id: "issue-size", key: "size" };
    const projectDefinition = { id: "project-size", key: "size" };
    const otherDefinition = { id: "other-size", key: "size" };
    const manager = {
      find: vi
        .fn()
        .mockResolvedValueOnce([issueDefinition])
        .mockResolvedValueOnce([projectDefinition])
        .mockResolvedValueOnce([otherDefinition]),
    };
    const transaction = { find: vi.fn().mockResolvedValue([]) };
    const getContext = vi.fn().mockReturnValue(manager);
    Object.assign(app.get(EntityManager), { getContext });

    await RequestContext.run(
      async () => {
        RequestContext.set(Workspace, alpha);
        RequestContext.set(AuthAbility, ability);
        const issues = Array.from({ length: 50 }, (_, i) =>
          Object.assign(new Issue(), {
            workspace: alpha,
            customFields: { "issue-size": i },
          }),
        );
        const reads = issues.map((issue) =>
          service.read(issue, ["size", "missing", "size"]),
        );
        const project = service.read(
          Object.assign(new Project(), {
            workspace: alpha,
            customFields: { "project-size": "S" },
          }),
          ["size"],
        );
        getContext.mockReturnValue(transaction);
        const separate = service.read(issues[0], ["size"]);
        getContext.mockReturnValue(manager);
        RequestContext.set(Workspace, beta);
        const other = service.read(
          Object.assign(new Issue(), {
            workspace: beta,
            customFields: { "other-size": 77 },
          }),
          ["size"],
        );

        const results = await Promise.all(reads);
        for (const [i, fields] of results.entries()) {
          expect(fields.map((field) => field?.jsonValue)).toEqual([
            i,
            undefined,
            i,
          ]);
          expect(fields[1]).toBeNull();
        }
        expect(await project).toMatchObject([{ jsonValue: "S" }]);
        expect(await other).toMatchObject([{ jsonValue: 77 }]);
        expect(await separate).toEqual([null]);
      },
      { type: "test" },
    );
    expect(transaction.find).toHaveBeenCalledTimes(1);
    expect(
      manager.find.mock.calls.map(([entity, where]) => [entity, where]),
    ).toEqual([
      [
        CustomFieldDefinition,
        {
          workspace: alpha.id,
          ownerType: "Issue",
          key: { $in: ["size", "missing"] },
        },
      ],
      [
        CustomFieldDefinition,
        { workspace: alpha.id, ownerType: "Project", key: { $in: ["size"] } },
      ],
      [
        CustomFieldDefinition,
        { workspace: beta.id, ownerType: "Issue", key: { $in: ["size"] } },
      ],
    ]);
    expect(authorization).toHaveBeenCalledTimes(53);
  } finally {
    authorization.mockRestore();
    await app.close();
  }
});

it("exposes field reads and optional value patches on the resource schema", async () => {
  @InputType()
  class EditIssueInput extends mixinCustomFieldsInput() {}
  @Resolver(() => Issue)
  class IssueResolver {
    @Mutation(() => Issue)
    editIssue(
      @Args("input", { type: () => EditIssueInput }) input: EditIssueInput,
    ) {
      return input;
    }
  }
  @Module({
    imports: [CustomFieldModule.forFeature([Issue, Project])],
    providers: [IssueResolver],
  })
  class IssueModule {}
  const module = await compile([
    IssueModule,
    GraphQLModule.forRoot({
      autoSchemaFile: true,
      graphiql: false,
      buildSchemaOptions: { orphanedTypes: [Project] },
    }),
  ]);
  const app = module.createNestApplication();
  try {
    await app.init();
    const schema = app.get(GraphQLSchemaHost).schema;
    const issue = schema.getType("Issue");
    assert(isObjectType(issue));
    expect(String(issue.getFields().customField.type)).toBe("CustomField");
    expect(String(issue.getFields().customFields.type)).toBe("[CustomField]!");
    const complexity = issue.getFields().customFields.extensions
      .complexity as (selection: {
      args: { keys: string[] };
      childComplexity: number;
    }) => number;
    expect(complexity({ args: { keys: [] }, childComplexity: 2 })).toBe(1);
    expect(
      complexity({ args: { keys: ["size", "priority"] }, childComplexity: 2 }),
    ).toBe(6);
    const input = schema.getType("EditIssueInput");
    assert(isInputObjectType(input));
    expect(String(input.getFields().customFields.type)).toBe(
      "[CustomFieldValueInput!]",
    );

    const field = schema.getType("CustomField");
    assert(isObjectType(field));
    expect(String(field.getFields().jsonValue.type)).toBe("JSON");
    expect(field.getFields()).not.toHaveProperty("value");
    const change = schema.getType("CustomFieldValueInput");
    assert(isInputObjectType(change));
    expect(String(change.getFields().value.type)).toBe("String");
  } finally {
    await app.close();
  }
});
