import { EntityManager, MikroORM } from "@mikro-orm/core";
import { AuthAbility, AuthModule, Workspace } from "@nest-boot/auth";
import {
  Args,
  Field,
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  GraphQLSchemaHost,
  ID,
  InputType,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleModule } from "@nest-boot/schedule";
import {
  type DynamicModule,
  type ExecutionContext,
  Module,
  Scope,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import {
  getNamedType,
  graphql,
  isEnumType,
  isInputObjectType,
  isObjectType,
} from "graphql";

import { CUSTOM_FIELD_OWNERS } from "../../src/custom-field.constants.js";
import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../../src/interfaces/has-custom-fields.interface.js";
import { CustomFieldOwnerResolver } from "../../src/resolvers/custom-field-owner.resolver.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import type { CustomFieldOwnerClass } from "../../src/types/custom-field-owner-class.type.js";
import { createCustomFieldResolver } from "../../src/utils/create-custom-field-resolver.util.js";
import { mixinCustomFieldsInput } from "../../src/utils/mixin-custom-fields-input.util.js";

class Owner implements CustomFieldOwner {
  id!: string;
  workspace!: CustomFieldOwner["workspace"];
  customFields!: CustomFieldOwner["customFields"];
}
class Issue extends Owner {}
class Project extends Owner {}

@Module({})
class MockInfrastructureModule {}

/**
 * @param modules - Static or dynamic modules under test.
 * @returns A compiled application container.
 */
function compile(...modules: (typeof CustomFieldModule | DynamicModule)[]) {
  return Test.createTestingModule({
    imports: [GraphQLSchemaBuilderModule, ...modules],
  })
    .overrideProvider(MikroORM)
    .useValue({
      em: {
        fork: vi.fn().mockReturnThis(),
        getConnection: () => ({}),
        getRepository: vi.fn(),
        getContext: vi.fn().mockReturnThis(),
      },
      close: vi.fn(),
    })
    .overrideModule(AuthModule)
    .useModule(MockInfrastructureModule)
    .overrideModule(ScheduleModule)
    .useModule(MockInfrastructureModule)
    .compile();
}

it("collects custom field owners registered across domain modules via forFeature and exports CustomFieldService", async () => {
  @Module({ imports: [CustomFieldModule.forFeature([Issue])] })
  class IssueModule {
    constructor(readonly customFieldService: CustomFieldService) {}
  }
  @Module({ imports: [CustomFieldModule.forFeature([Project])] })
  class ProjectModule {}

  const app = await compile(
    CustomFieldModule,
    { module: IssueModule },
    { module: ProjectModule },
  );
  try {
    expect(app.get(IssueModule).customFieldService).toBeInstanceOf(
      CustomFieldService,
    );
    const entities =
      app.get<ReadonlyMap<string, CustomFieldOwnerClass>>(CUSTOM_FIELD_OWNERS);
    expect(entities.size).toBe(2);
    expect(entities.get("Issue")).toBe(Issue);
    expect(entities.get("Project")).toBe(Project);
  } finally {
    await app.close();
  }
});

it("starts with an empty registry and omits CustomFieldRootResolver when no owners are registered", async () => {
  const app = await compile(CustomFieldModule);
  try {
    expect(app.get(CUSTOM_FIELD_OWNERS)).toEqual(new Map());
    expect(() => app.get(CustomFieldRootResolver)).toThrow();
  } finally {
    await app.close();
  }
});

it("rejects duplicate owner classes", async () => {
  await expect(
    compile(CustomFieldModule.forFeature([Issue, Issue])),
  ).rejects.toThrow("Duplicate custom field owner: Issue");
});

it("rejects different owner names with the same GraphQL enum value", async () => {
  class IssueLabel extends Owner {}
  class Issue_label extends Owner {}
  await expect(
    compile(CustomFieldModule.forFeature([IssueLabel, Issue_label])),
  ).rejects.toThrow("Duplicate CustomFieldOwnerType enum value: ISSUE_LABEL");
});

it("updates enum definitions cleanly across sequential applications and guards concurrent conflicts", async () => {
  class IssueLabel extends Owner {}
  const issueApp = await compile(CustomFieldModule.forFeature([Issue]));
  try {
    const resolver = issueApp.get(CustomFieldRootResolver);
    const schema = await issueApp
      .get(GraphQLSchemaFactory)
      .create([resolver.constructor]);
    const type = schema.getType("CustomFieldOwnerType");
    assert(isEnumType(type));
    const definition = schema.getType("CustomFieldDefinition");
    assert(isObjectType(definition));
    expect(getNamedType(definition.getFields().ownerType.type)).toBe(type);
    expect(type.getValues().map((entry) => [entry.name, entry.value])).toEqual([
      ["ISSUE", "Issue"],
    ]);

    await expect(
      compile(CustomFieldModule.forFeature([IssueLabel])),
    ).rejects.toThrow(
      "Concurrent CustomFieldModule applications must register the same owner types",
    );
  } finally {
    await issueApp.close();
  }

  const labelApp = await compile(CustomFieldModule.forFeature([IssueLabel]));
  try {
    const resolver = labelApp.get(CustomFieldRootResolver);
    const schema = await labelApp
      .get(GraphQLSchemaFactory)
      .create([resolver.constructor]);
    const type = schema.getType("CustomFieldOwnerType");
    assert(isEnumType(type));
    expect(type.getValues().map((entry) => [entry.name, entry.value])).toEqual([
      ["ISSUE_LABEL", "IssueLabel"],
    ]);
  } finally {
    await labelApp.close();
  }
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
  const app = await compile(CustomFieldModule.forFeature([Issue]));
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
  const app = await compile(CustomFieldModule.forFeature([Issue, Project]));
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
    expect(manager.find.mock.calls).toEqual([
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
  @ObjectType({ implements: () => [HasCustomFields] })
  class Task extends Owner {
    @Field(() => ID) declare id: string;
  }
  @InputType()
  class EditTaskInput extends mixinCustomFieldsInput() {}
  @Resolver(() => Task)
  class TaskResolver {
    @Mutation(() => Task)
    editTask(
      @Args("input", { type: () => EditTaskInput }) input: EditTaskInput,
    ) {
      return input;
    }
  }
  const app = await compile(CustomFieldModule.forFeature([Task]));
  try {
    const root = app.get(CustomFieldRootResolver);
    const schema = await app
      .get(GraphQLSchemaFactory)
      .create([
        root.constructor,
        TaskResolver,
        CustomFieldOwnerResolver,
        createCustomFieldResolver(Task),
      ]);
    const task = schema.getType("Task");
    assert(isObjectType(task));
    expect(String(task.getFields().customField.type)).toBe("CustomField");
    expect(String(task.getFields().customFields.type)).toBe("[CustomField]!");
    const complexity = task.getFields().customFields.extensions
      .complexity as (selection: {
      args: { keys: string[] };
      childComplexity: number;
    }) => number;
    expect(complexity({ args: { keys: [] }, childComplexity: 2 })).toBe(1);
    expect(
      complexity({ args: { keys: ["size", "priority"] }, childComplexity: 2 }),
    ).toBe(6);
    const input = schema.getType("EditTaskInput");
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

it("exposes registered custom-field operations to a request-scoped global guard", async () => {
  @ObjectType({ implements: () => [HasCustomFields] })
  class Ticket extends Owner {
    @Field(() => ID) declare id: string;
  }
  @Resolver()
  class TicketResolver {
    @Query(() => Ticket)
    ticket() {
      return new Ticket();
    }
  }
  const guarded = vi.fn((_context: ExecutionContext) => true);
  @Module({
    providers: [
      TicketResolver,
      {
        provide: APP_GUARD,
        scope: Scope.REQUEST,
        useFactory: () => ({ canActivate: guarded }),
      },
    ],
  })
  class TicketModule {}
  const module = await compile(
    { module: TicketModule },
    GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
    CustomFieldModule.forFeature([Ticket]),
  );
  const app = module.createNestApplication();
  try {
    await app.init();
    const schema = app.get(GraphQLSchemaHost).schema;
    expect(
      schema.getMutationType()?.getFields().createCustomFieldDefinition,
    ).toBeDefined();
    const lookup = vi
      .spyOn(app.get(CustomFieldService), "getDefinition")
      .mockResolvedValue(null);
    expect(
      await graphql({
        schema,
        contextValue: { req: {} },
        source: '{ customFieldDefinition(id: "missing") { id } }',
      }),
    ).toEqual({ data: { customFieldDefinition: null } });
    expect(lookup).toHaveBeenCalledWith("missing");
    expect(
      guarded.mock.calls.map(([context]) => context.getHandler().name),
    ).toContain("customFieldDefinition");
  } finally {
    await app.close();
  }
});
