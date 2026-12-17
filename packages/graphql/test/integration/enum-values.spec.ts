import { Test } from "@nestjs/testing";
import { graphql, isEnumType } from "graphql";

import {
  Args,
  GraphQLModule,
  GraphQLSchemaHost,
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
