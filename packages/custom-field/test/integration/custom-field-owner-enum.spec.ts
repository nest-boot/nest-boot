import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  Field,
  GraphQLModule,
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
} from "graphql";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../../src/interfaces/has-custom-fields.interface.js";
import { CustomFieldService } from "../../src/services/custom-field.service.js";
import type { CustomFieldOwnerClass } from "../../src/types/custom-field-owner-class.type.js";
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
class DomainResolver {
  @Query(() => Issue) issue() {
    return new Issue();
  }
  @Query(() => Project) project() {
    return new Project();
  }
}
@Module({ providers: [DomainResolver] })
class DomainModule {}

/**
 * @param owners - One feature registration per domain.
 * @param autoSchemaFile - Optional SDL destination.
 * @returns The application ready for schema inspection and execution.
 */
async function boot(
  owners: CustomFieldOwnerClass[],
  autoSchemaFile: string | true = true,
) {
  const module = await compileCustomFieldModule(
    { module: DomainModule },
    GraphQLModule.forRoot({ autoSchemaFile, graphiql: false }),
    ...owners.map((owner) => CustomFieldModule.forFeature([owner])),
  );
  const app = module.createNestApplication();
  try {
    await app.init();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}

it("isolates enum members across concurrent apps, including SDL, inputs and outputs", async () => {
  const directory = await mkdtemp(join(tmpdir(), "custom-field-schema-"));
  const path = join(directory, "schema.gql");
  try {
    const [both, project] = await Promise.all([
      boot([Issue, Project], path),
      boot([Project]),
    ]);
    try {
      const schema = both.get(GraphQLSchemaHost).schema;
      const type = schema.getType("CustomFieldOwnerType");
      assert(isEnumType(type));
      expect(type.getValues().map(({ name, value }) => [name, value])).toEqual([
        ["ISSUE", "Issue"],
        ["PROJECT", "Project"],
      ]);
      expect(type.getValue("ISSUE")?.description).toContain("`Issue`");
      expect(await readFile(path, "utf8")).toContain(
        "enum CustomFieldOwnerType",
      );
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
      const create = vi
        .spyOn(both.get(CustomFieldService), "createDefinition")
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
      const other = project.get(GraphQLSchemaHost).schema;
      const otherType = other.getType("CustomFieldOwnerType");
      assert(isEnumType(otherType));
      expect(otherType.getValues().map(({ name }) => name)).toEqual([
        "PROJECT",
      ]);
      expect(
        (
          await graphql({
            schema: other,
            source: query,
            variableValues: { owner: "ISSUE" },
          })
        ).errors?.[0].message,
      ).toContain("ISSUE");
    } finally {
      await Promise.all([both.close(), project.close()]);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("can start with different owners after a provider prevents compilation", async () => {
  @Module({
    imports: [CustomFieldModule.forFeature([Issue])],
    providers: [
      {
        provide: "failing infrastructure",
        inject: [CustomFieldService],
        useFactory: async () => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          throw new Error("infrastructure unavailable");
        },
      },
    ],
  })
  class FailingModule {}
  await expect(
    compileCustomFieldModule({ module: FailingModule }),
  ).rejects.toThrow("infrastructure unavailable");
  const app = await boot([Project]);
  try {
    const type = app
      .get(GraphQLSchemaHost)
      .schema.getType("CustomFieldOwnerType");
    assert(isEnumType(type));
    expect(type.getValues().map(({ name }) => name)).toEqual(["PROJECT"]);
  } finally {
    await app.close();
  }
});
