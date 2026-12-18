import { GraphQLInt, GraphQLObjectType } from "graphql";

import { estimateFieldCost } from "./estimate-field-cost.util.js";

it.each([
  {
    reason: "negative base offset by a positive field cost",
    mutationComplexity: -1,
    complexity: 2,
  },
  {
    reason: "overflow when adding finite costs",
    mutationComplexity: Number.MAX_VALUE,
    complexity: Number.MAX_VALUE,
  },
])("rejects a mutation with $reason", ({ mutationComplexity, complexity }) => {
  const type = new GraphQLObjectType({
    name: "Mutation",
    fields: {
      write: {
        type: GraphQLInt,
        extensions: { mutationComplexity, complexity },
      },
    },
  });
  const field = type.getFields().write;
  assert(field);
  expect(() =>
    estimateFieldCost({ type, field, args: {}, childComplexity: 0 }, true, 0),
  ).toThrow(
    expect.objectContaining({
      extensions: expect.objectContaining({ code: "BAD_USER_INPUT" }),
    }),
  );
});
