import { Test } from "@nestjs/testing";
import { graphql, isEnumType } from "graphql";

import {
  Args,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  InputType,
  Query,
  Resolver,
} from "../../src/index.js";

const OwnerType = Object.freeze<Record<string, string>>({});

@Resolver()
class OwnerResolver {
  @Query(() => OwnerType, { description: "Owner of the record." })
  owner(
    @Args("type", { type: () => OwnerType, description: "Resource type." })
    type: string,
  ) {
    return type;
  }
}

it("uses native enum values for inputs and outputs without requiring member descriptions", async () => {
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLModule.forFeature({
        enums: [
          {
            type: OwnerType,
            name: "OwnerType",
            description: "Resources that can own a record.",
            values: {
              ISSUE: { value: "Issue", description: "An issue." },
              PROJECT: { deprecationReason: "Use ISSUE." },
            },
          },
        ],
      }),
    ],
    providers: [OwnerResolver],
  }).compile();
  const app = module.createNestApplication();
  try {
    await app.init();
    const schema = app.get(GraphQLSchemaHost).schema;
    const type = schema.getType("OwnerType");
    assert(isEnumType(type));
    expect(type.parseValue("ISSUE")).toBe("Issue");
    expect(type.getValue("ISSUE")?.description).toBe("An issue.");
    expect(type.serialize("PROJECT")).toBe("PROJECT");
    expect(type.getValue("PROJECT")?.deprecationReason).toBe("Use ISSUE.");
    expect(await graphql({ schema, source: "{owner(type:ISSUE)}" })).toEqual({
      data: { owner: "ISSUE" },
    });
    expect(
      (await graphql({ schema, source: "{owner(type:INVALID)}" })).errors?.[0]
        .message,
    ).toContain("INVALID");
  } finally {
    await app.close();
  }
});

it("rejects structurally equal enum values with different identities", async () => {
  const feature = (value: object) =>
    GraphQLModule.forFeature({
      enums: [
        { type: OwnerType, name: "OwnerType", values: { ISSUE: { value } } },
      ],
    });
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      feature({ kind: "issue" }),
      feature({ kind: "issue" }),
    ],
    providers: [OwnerResolver],
  }).compile();
  try {
    await expect(module.init()).rejects.toThrow(
      "Conflicting GraphQL enum definitions for OwnerType",
    );
  } finally {
    await module.close();
  }
});

it("preserves object-valued enum members in argument and nested list defaults", async () => {
  const issue = Object.freeze({ kind: "issue" });
  @InputType()
  class Filter {
    @Field(() => [OwnerType], { defaultValue: [issue] })
    owners!: (typeof issue)[];
  }
  @Resolver()
  class Catalog {
    @Query(() => [OwnerType])
    owners(
      @Args("owner", { type: () => OwnerType, defaultValue: "ISSUE" })
      owner: typeof issue,
      @Args("filter", { type: () => Filter, defaultValue: {} }) filter: Filter,
    ) {
      return [owner, ...filter.owners.splice(0)];
    }
  }
  const module = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot({ autoSchemaFile: true }),
      GraphQLModule.forFeature({
        enums: [
          {
            type: OwnerType,
            name: "OwnerType",
            values: { ISSUE: { value: issue } },
          },
        ],
      }),
    ],
    providers: [Catalog],
  }).compile();
  try {
    await module.init();
    const schema = module.get(GraphQLSchemaHost).schema;
    for (const source of [
      "{owners}",
      "{owners(owner: ISSUE, filter: {})}",
      "{owners}",
    ]) {
      expect(await graphql({ schema, source })).toEqual({
        data: { owners: ["ISSUE", "ISSUE"] },
      });
    }
  } finally {
    await module.close();
  }
});
