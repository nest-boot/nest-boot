import * as fc from "fast-check";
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
      extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
    }),
  );
});

it("rejects a negative fixed cost even when child fields offset it", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 1000 }),
      fc.nat(),
      (offset, extra) => {
        const type = new GraphQLObjectType({
          name: "Query",
          fields: {
            book: { type: GraphQLInt, extensions: { complexity: -offset } },
          },
        });
        const field = type.getFields().book;
        expect(() =>
          estimateFieldCost(
            { type, field, args: {}, childComplexity: offset + extra },
            false,
            0,
          ),
        ).toThrow("Field complexity must be a finite non-negative number.");
      },
    ),
  );
});
