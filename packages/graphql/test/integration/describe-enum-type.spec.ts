import { Test } from "@nestjs/testing";
import { isEnumType } from "graphql";

import {
  Args,
  describeEnumType,
  type GraphQLFeatureOptions,
  GraphQLModule,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  Query,
  Resolver,
} from "../../src/index.js";

/* eslint-disable nest-boot/enum-member-naming -- Exercise numeric reverse mappings supplied by external TypeScript enums. */
enum Priority {
  LOW = 1,
  HIGH = 2,
}
/* eslint-enable nest-boot/enum-member-naming */

const options = {
  name: "Priority",
  description: "Issue urgency.",
  valuesMap: {
    LOW: { description: "Can wait." },
    HIGH: { description: "Needs attention.", deprecationReason: "Use LOW." },
  },
};
describeEnumType(Priority, options);

@Resolver()
class TicketResolver {
  @Query(() => Priority)
  priority(@Args("input", { type: () => Priority }) input: Priority) {
    return input;
  }
}

const build = async (...features: GraphQLFeatureOptions[]) => {
  const ref = await Test.createTestingModule({
    imports: [
      GraphQLSchemaBuilderModule,
      ...features.map((feature) => GraphQLModule.forFeature(feature)),
    ],
  }).compile();
  try {
    return await ref.get(GraphQLSchemaFactory).create([TicketResolver]);
  } finally {
    await ref.close();
  }
};

it("resolves the same numeric enum for arguments and results without adding members", async () => {
  const schema = await build({ enums: [Priority] }, { enums: [Priority] });
  const type = schema.getType("Priority");
  assert(isEnumType(type));
  expect(type.description).toBe(options.description);
  expect(type.getValues().map(({ name }) => name)).toEqual(["LOW", "HIGH"]);
  expect(type.getValue("HIGH")).toMatchObject(options.valuesMap.HIGH);
  expect(type.coerceInputValue("LOW")).toBe(1);
  expect(type.coerceOutputValue(2)).toBe("HIGH");
  expect(Object.keys(Priority)).toEqual(["1", "2", "LOW", "HIGH"]);
});

it("requires registration in each application", async () => {
  await build({ enums: [Priority] });
  await expect(build()).rejects.toThrow(/Cannot determine/);
});

it("rejects an enum without a declaration", async () => {
  await expect(build({ enums: [{ OPEN: "open" }] })).rejects.toThrow(
    "describeEnumType",
  );
});
