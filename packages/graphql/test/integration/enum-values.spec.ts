import { Test } from "@nestjs/testing";
import { graphql, isEnumType } from "graphql";

import {
  Args,
  createDynamicEnumType,
  Field,
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  GraphQLSchemaHost,
  InputType,
  Query,
  Resolver,
} from "../../src/index.js";

const OwnerType = createDynamicEnumType({
  name: "OwnerType",
  description: "Resources that can own a record.",
});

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
    expect(type.description).toBe("Resources that can own a record.");
    expect(type.coerceInputValue("ISSUE")).toBe("Issue");
    expect(type.getValue("ISSUE")?.description).toBe("An issue.");
    expect(type.coerceOutputValue("PROJECT")).toBe("PROJECT");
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

describe.each(["reference", "deep-hash"] as const)(
  "feature registrations with %s module IDs",
  (moduleIdGeneratorAlgorithm) => {
    const user = createDynamicEnumType({
      name: "UserResource",
      description: "User resources.",
    });
    const workspace = createDynamicEnumType({
      name: "WorkspaceResource",
      description: "Workspace resources.",
    });

    it.each([
      [user, workspace],
      [workspace, user],
    ])(
      "keeps both explicitly registered enum roots in import order %#",
      async (first, second) => {
        @Resolver()
        class StatusResolver {
          @Query(() => Boolean)
          ready() {
            return true;
          }
        }

        const ref = await Test.createTestingModule(
          {
            imports: [
              GraphQLSchemaBuilderModule,
              GraphQLModule.forFeature({
                enums: [
                  { type: user, values: { TASK: {} } },
                  {
                    type: workspace,
                    values: { PROJECT: {} },
                  },
                ],
              }),
              GraphQLModule.forFeature({ types: [first] }),
              GraphQLModule.forFeature({ types: [second] }),
            ],
          },
          { moduleIdGeneratorAlgorithm },
        ).compile();
        try {
          const schema = await ref
            .get(GraphQLSchemaFactory)
            .create([StatusResolver]);
          expect(isEnumType(schema.getType("UserResource"))).toBe(true);
          expect(isEnumType(schema.getType("WorkspaceResource"))).toBe(true);
        } finally {
          await ref.close();
        }
      },
    );

    it("rejects structurally equal enum values with different identities", async () => {
      const feature = (value: object) =>
        GraphQLModule.forFeature({
          enums: [
            {
              type: OwnerType,
              values: { ISSUE: { value } },
            },
          ],
        });
      const module = await Test.createTestingModule(
        {
          imports: [
            GraphQLModule.forRoot({ autoSchemaFile: true }),
            feature({ kind: "issue" }),
            feature({ kind: "issue" }),
          ],
          providers: [OwnerResolver],
        },
        { moduleIdGeneratorAlgorithm },
      ).compile();
      try {
        await expect(module.init()).rejects.toThrow(
          "Conflicting GraphQL enum definitions for OwnerType",
        );
      } finally {
        await module.close();
      }
    });
  },
);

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
