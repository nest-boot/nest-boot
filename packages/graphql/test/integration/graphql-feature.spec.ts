import { Test } from "@nestjs/testing";
import { isEnumType, isInterfaceType } from "graphql";

import {
  Field,
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ID,
  InterfaceType,
  ObjectType,
  Query,
  Resolver,
} from "../../src/index.js";

@InterfaceType()
abstract class Resource {
  @Field(() => ID)
  id!: string;
}

@ObjectType({ implements: [Resource] })
class Article implements Resource {
  @Field(() => ID)
  id!: string;
}

@ObjectType({ implements: [Resource] })
class Image implements Resource {
  @Field(() => ID)
  id!: string;
}

const access = Object.freeze({});
const unused = { OTHER: "other" };

@Resolver()
class CatalogResolver {
  @Query(() => Resource)
  resource() {
    return null;
  }

  @Query(() => access)
  access() {
    return "read";
  }
}

/**
 * Compiles one application sharing the resolver and interface.
 * @param implementation - Concrete type for this application.
 * @param permission - GraphQL name of the read permission.
 * @returns Independent GraphQL schema.
 */
async function build(implementation: typeof Article, permission: string) {
  const ref = await Test.createTestingModule({
    imports: [
      GraphQLSchemaBuilderModule,
      GraphQLModule.forFeature({
        types: [implementation],
        enums: [{ type: unused, name: "Unused" }],
      }),
      GraphQLModule.forFeatureAsync({
        useFactory: async () => ({
          enums: [
            {
              type: access,
              name: "Access",
              values: { [permission]: { value: "read" } },
            },
          ],
        }),
      }),
    ],
  }).compile();
  try {
    return await ref.get(GraphQLSchemaFactory).create([CatalogResolver]);
  } finally {
    await ref.close();
  }
}

it("isolates registrations when two applications compile shared declarations concurrently", async () => {
  const [articles, images] = await Promise.all([
    build(Article, "READ_ARTICLE"),
    build(Image, "READ_IMAGE"),
  ]);
  for (const [schema, model, permission] of [
    [articles, Article, "READ_ARTICLE"],
    [images, Image, "READ_IMAGE"],
  ] as const) {
    const resource = schema.getType("Resource");
    const permissions = schema.getType("Access");
    assert(isInterfaceType(resource));
    assert(isEnumType(permissions));
    expect(schema.getPossibleTypes(resource).map((type) => type.name)).toEqual([
      model.name,
    ]);
    expect(permissions.serialize("read")).toBe(permission);
    expect(schema.getType("Unused")).toBeUndefined();
  }
});
