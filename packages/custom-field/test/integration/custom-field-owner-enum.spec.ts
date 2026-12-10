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
} from "graphql";

import { CustomFieldModule } from "../../src/custom-field.module.js";
import { CustomFieldDefinition } from "../../src/entities/custom-field-definition.entity.js";
import type { CustomFieldOwner } from "../../src/interfaces/custom-field-owner.interface.js";
import { HasCustomFields } from "../../src/interfaces/has-custom-fields.interface.js";
import { CustomFieldRootResolver } from "../../src/resolvers/custom-field-root.resolver.js";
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

it("generates the owner enum with GraphQLSchemaFactory without starting an HTTP application", async () => {
  const module = await compileCustomFieldModule(
    CustomFieldModule.forFeature([Issue]),
    CustomFieldModule.forFeature([Project]),
  );
  try {
    const raw = await module
      .get(GraphQLSchemaFactory)
      .create([CustomFieldRootResolver]);
    const rawType = raw.getType("CustomFieldOwnerType");
    assert(isEnumType(rawType));
    expect(rawType.getValues().map(({ name, value }) => [name, value])).toEqual(
      [
        ["ISSUE", "Issue"],
        ["PROJECT", "Project"],
      ],
    );
  } finally {
    await module.close();
  }
});

it("exposes the registered owners in the generated SDL and executable schema", async () => {
  const directory = await mkdtemp(join(tmpdir(), "custom-field-schema-"));
  const path = join(directory, "schema.gql");
  try {
    const app = await boot([Issue, Project], path);
    try {
      const schema = app.get(GraphQLSchemaHost).schema;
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
        .spyOn(app.get(CustomFieldService), "createDefinition")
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
