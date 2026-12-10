import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
import { Module } from "@nestjs/common";
import {
  getNamedType,
  graphql,
  isEnumType,
  isInputObjectType,
  isObjectType,
  printType,
} from "graphql";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../../src/interfaces/has-custom-fields.interface.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import { compileCustomFieldModule } from "../custom-field-module.fixture.js";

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
@Module({
  imports: [CustomFieldModule.forFeature([Issue])],
  providers: [IssueResolver],
})
class IssueModule {
  constructor(readonly customFieldService: CustomFieldService) {}
}

@Module({
  imports: [CustomFieldModule.forFeature([Project])],
  providers: [ProjectResolver],
})
class ProjectModule {}

it("uses the same owner enum for standalone code generation and the running application", async () => {
  const directory = await mkdtemp(join(tmpdir(), "custom-field-schema-"));
  const path = join(directory, "schema.gql");
  try {
    const module = await compileCustomFieldModule(
      GraphQLModule.forRoot({ autoSchemaFile: path, graphiql: false }),
      IssueModule,
      ProjectModule,
    );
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
      const definition = schema.getType("CustomFieldDefinition");
      const input = schema.getType("CreateCustomFieldDefinitionInput");
      assert(isObjectType(definition) && isInputObjectType(input));
      expect(getNamedType(definition.getFields().ownerType.type)).toBe(type);
      expect(getNamedType(input.getFields().ownerType.type)).toBe(type);
      const ownerArg = schema
        .getQueryType()
        ?.getFields()
        .customFieldDefinitions.args.find((arg) => arg.name === "ownerType");
      expect(getNamedType(ownerArg?.type)).toBe(type);

      const query =
        'mutation ($owner: CustomFieldOwnerType!) { createCustomFieldDefinition(input: {ownerType: $owner, key: "size", name: "Size", type: TEXT}) { ownerType } }';
      const service = app.get(IssueModule).customFieldService;
      expect(service).toBe(app.get(CustomFieldService));
      const create = vi
        .spyOn(service, "createDefinition")
        .mockResolvedValue(
          Object.assign(new CustomFieldDefinition(), { ownerType: "Issue" }),
        );
      expect(
        await graphql({
          schema,
          source: query,
          variableValues: { owner: "ISSUE" },
        }),
      ).toEqual({
        data: { createCustomFieldDefinition: { ownerType: "ISSUE" } },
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
      expect(create).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
