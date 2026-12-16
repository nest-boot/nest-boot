import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { BaseEntity } from "@nest-boot/database";
import {
  Field,
  GraphQLModule,
  GraphQLSchemaFactory,
  GraphQLSchemaHost,
  ID,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { type ExecutionContext, Module, Scope } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { graphql, isEnumType, printType } from "graphql";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../../src/interfaces/has-custom-fields.interface.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import { mixinCustomFields } from "../../src/utils/mixin-custom-fields.util.js";
import { compileCustomFieldModule } from "../custom-field-module.fixture.js";

@ObjectType({ isAbstract: true })
abstract class Owner
  extends mixinCustomFields(BaseEntity)
  implements CustomFieldOwner
{
  workspace!: CustomFieldOwner["workspace"];
}
@ObjectType()
class Issue extends Owner {
  @Field(() => ID) declare id: string;
}
abstract class ProjectOwner
  extends mixinCustomFields(BaseEntity)
  implements CustomFieldOwner
{
  workspace!: CustomFieldOwner["workspace"];
}

@ObjectType({ implements: () => [HasCustomFields] })
class Project extends ProjectOwner {
  @Field(() => ID) declare id: string;
}
@Resolver()
class IssueResolver {
  @Query(() => Issue) issue() {
    return new Issue();
  }
}
@Resolver()
class ProjectResolver {
  @Query(() => Project) project() {
    return new Project();
  }
}
const authorize = vi.fn((_context: ExecutionContext) => true);

@Module({
  imports: [CustomFieldModule.forFeature([Issue])],
  providers: [
    IssueResolver,
    {
      provide: APP_GUARD,
      scope: Scope.REQUEST,
      useFactory: () => ({ canActivate: authorize }),
    },
  ],
})
class IssueModule {
  constructor(readonly customFieldService: CustomFieldService) {}
}

@Module({
  imports: [CustomFieldModule.forFeature([Project])],
  providers: [ProjectResolver],
})
class ProjectModule {}

it("uses the same owner enum in generated schemas and guarded GraphQL operations", async () => {
  const directory = await mkdtemp(join(tmpdir(), "custom-field-schema-"));
  const path = join(directory, "schema.gql");
  try {
    const module = await compileCustomFieldModule([
      GraphQLModule.forRoot({ autoSchemaFile: path, graphiql: false }),
      IssueModule,
      ProjectModule,
    ]);
    const app = module.createNestApplication();
    try {
      const raw = await module
        .get(GraphQLSchemaFactory)
        .create([CustomFieldRootResolver]);
      const rawType = raw.getType("CustomFieldOwnerType");
      assert(isEnumType(rawType));
      expect(
        rawType.getValues().map(({ name, value }) => [name, value]),
      ).toEqual([
        ["ISSUE", "Issue"],
        ["PROJECT", "Project"],
      ]);

      await app.init();
      const schema = app.get(GraphQLSchemaHost).schema;
      const type = schema.getType("CustomFieldOwnerType");
      assert(isEnumType(type));
      expect(type.getValues()).toEqual(rawType.getValues());
      expect(type.getValue("ISSUE")?.description).toContain("`Issue`");
      expect(await readFile(path, "utf8")).toContain(printType(type));
      const query =
        'mutation ($owner: CustomFieldOwnerType!) { createCustomFieldDefinition(input: {ownerType: $owner, key: "size", name: "Size", type: TEXT}) { ownerType readRoles writeRoles } }';
      const service = app.get(IssueModule).customFieldService;
      expect(service).toBe(app.get(CustomFieldService));
      const create = vi.spyOn(service, "createDefinition").mockResolvedValue(
        Object.assign(new CustomFieldDefinition(), {
          ownerType: "Issue",
          readRoles: ["admin", "retired"],
          writeRoles: ["retired"],
        }),
      );
      expect(
        await graphql({
          schema,
          source: query,
          contextValue: { req: {} },
          variableValues: { owner: "ISSUE" },
        }),
      ).toEqual({
        data: {
          createCustomFieldDefinition: {
            ownerType: "ISSUE",
            readRoles: ["ADMIN"],
            writeRoles: [],
          },
        },
      });
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ ownerType: "Issue" }),
      );
      const invalid = await graphql({
        schema,
        source: query,
        variableValues: { owner: "UNREGISTERED" },
      });
      expect(invalid.errors?.[0].message).toContain("UNREGISTERED");
      authorize.mockReturnValueOnce(false);
      const forbidden = await graphql({
        schema,
        source: query,
        contextValue: { req: {} },
        variableValues: { owner: "ISSUE" },
      });
      expect(forbidden.errors?.[0].message).toBe("Forbidden resource");
      expect(create).toHaveBeenCalledTimes(1);

      const lookup = vi.spyOn(service, "getDefinition").mockResolvedValue(null);
      const list = vi.spyOn(service, "listDefinitions").mockResolvedValue({
        edges: [],
        pageInfo: {
          hasNextPage: false,
          hasPreviousPage: false,
          startCursor: null,
          endCursor: null,
        },
      });
      const read = vi.spyOn(service, "read").mockResolvedValue([null]);
      expect(
        await graphql({
          schema,
          contextValue: { req: {} },
          source: `{
            customFieldDefinition(id: "missing") { id }
            customFieldDefinitions(ownerType: PROJECT, first: 1) { edges { cursor } }
            issue {
              customField(key: "size") { jsonValue }
              customFields(keys: ["priority"]) { jsonValue }
            }
            project {
              ... on HasCustomFields {
                customFields(keys: ["size"]) { jsonValue }
              }
            }
          }`,
        }),
      ).toEqual({
        data: {
          customFieldDefinition: null,
          customFieldDefinitions: { edges: [] },
          issue: { customField: null, customFields: [null] },
          project: { customFields: [null] },
        },
      });
      expect(lookup).toHaveBeenCalledWith("missing");
      expect(list).toHaveBeenCalledWith(
        "Project",
        expect.objectContaining({ first: 1 }),
      );
      expect(read).toHaveBeenCalledWith(expect.any(Issue), ["size"]);
      expect(read).toHaveBeenCalledWith(expect.any(Issue), ["priority"]);
      expect(read).toHaveBeenCalledWith(expect.any(Project), ["size"]);

      const update = vi
        .spyOn(service, "updateDefinition")
        .mockResolvedValue(
          Object.assign(new CustomFieldDefinition(), { name: "Updated" }),
        );
      const remove = vi
        .spyOn(service, "deleteDefinition")
        .mockResolvedValue("existing");
      expect(
        await graphql({
          schema,
          contextValue: { req: {} },
          source: `mutation {
            updateCustomFieldDefinition(input: { id: "existing", name: "Updated" }) { name }
            deleteCustomFieldDefinition(id: "existing")
          }`,
        }),
      ).toEqual({
        data: {
          updateCustomFieldDefinition: { name: "Updated" },
          deleteCustomFieldDefinition: "existing",
        },
      });
      expect(update).toHaveBeenCalledWith({ id: "existing", name: "Updated" });
      expect(remove).toHaveBeenCalledWith("existing");
    } finally {
      await app.close();
    }

    class Task extends Owner {}
    const next = await compileCustomFieldModule([
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      IssueModule,
      CustomFieldModule.forFeature([Task]),
    ]);
    try {
      const schema = await next
        .get(GraphQLSchemaFactory)
        .create([CustomFieldRootResolver]);
      const type = schema.getType("CustomFieldOwnerType");
      assert(isEnumType(type));
      expect(type.getValues().map(({ name }) => name)).toEqual([
        "ISSUE",
        "TASK",
      ]);
      expect(type.getValue("TASK")?.description).toContain("`Task`");
    } finally {
      await next.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
