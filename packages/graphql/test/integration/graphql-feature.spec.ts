import { Test } from "@nestjs/testing";
import { isEnumType, isInterfaceType } from "graphql";

import {
  createDynamicEnumType,
  describeEnumType,
  Field,
  type GraphQLEnumOptions,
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

const access = createDynamicEnumType({
  name: "Access",
  description: "Available permissions.",
});
const unused = { OTHER: "other" };
describeEnumType(unused, {
  name: "Unused",
  description: "Unreferenced enum.",
  valuesMap: { OTHER: { description: "Other." } },
});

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
 * @param shared - Optional definition contributed by another feature.
 * @returns Independent GraphQL schema.
 */
async function build(
  implementation: typeof Article,
  permission: string,
  shared?: GraphQLEnumOptions,
) {
  const ref = await Test.createTestingModule({
    imports: [
      GraphQLSchemaBuilderModule,
      GraphQLModule.forFeature({
        types: [implementation],
        enums: [shared ?? unused],
      }),
      GraphQLModule.forFeature({
        enums: [
          {
            type: access,
            values: { [permission]: { value: "read" } },
          },
        ],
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
    expect(permissions.coerceOutputValue("read")).toBe(permission);
    expect(schema.getType("Unused")).toBeUndefined();
  }
});

it("merges contributions without mutating the shared definition across builds", async () => {
  const shared = {
    type: access,
    values: Object.freeze({ WRITE: { value: "write" } }),
  };
  for (const permission of ["READ", "VIEW"]) {
    const schema = await build(Article, permission, shared);
    const type = schema.getType("Access");
    assert(isEnumType(type));
    expect(type.getValues()).toHaveLength(2);
    expect(type.coerceInputValue(permission)).toBe("read");
    expect(type.coerceOutputValue("write")).toBe("WRITE");
  }
});

it("deduplicates equivalent members across features", async () => {
  const schema = await build(Article, "READ", {
    type: access,
    values: { READ: { value: "read" }, WRITE: { value: "write" } },
  });
  const type = schema.getType("Access");
  assert(isEnumType(type));
  expect(type.getValues()).toHaveLength(2);
});

const conflicts: GraphQLEnumOptions[] = [
  { type: access, values: { VIEW: { value: "read" } } },
  { type: access, values: { READ: { value: "write" } } },
  {
    type: access,
    values: { READ: { value: "read", description: "Another description" } },
  },
];
it.each(conflicts)(
  "rejects conflicting enum definitions %j",
  async (definition) => {
    await expect(build(Article, "READ", definition)).rejects.toThrow(
      "Conflicting GraphQL enum definitions for Access",
    );
  },
);
