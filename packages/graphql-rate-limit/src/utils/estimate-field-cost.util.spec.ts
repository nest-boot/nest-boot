import * as fc from "fast-check";
import { GraphQLInt, GraphQLObjectType } from "graphql";

import { estimateFieldCost } from "./estimate-field-cost.util.js";

const book = new GraphQLObjectType({
  name: "Book",
  fields: { id: { type: GraphQLInt } },
});

/**
 * @param extensions Field metadata on the executable schema.
 * @param childComplexity Cost of the selected book fields.
 * @returns Estimated cost of the root mutation.
 */
function estimateMutation(
  extensions: Record<string, unknown>,
  childComplexity: number,
) {
  const type = new GraphQLObjectType({
    name: "Mutation",
    fields: { publish: { type: book, extensions } },
  });
  const field = type.getFields().publish;
  return estimateFieldCost(
    { type, field, args: {}, parentArgs: {}, childComplexity },
    true,
    0,
  );
}

it("charges the fixed mutation base even with a legacy extension and zero field cost", () => {
  expect(estimateMutation({ mutationComplexity: 0, complexity: 0 }, 3)).toBe(
    13,
  );
});

it("rejects overflow when adding finite field and child costs", () => {
  expect(() =>
    estimateMutation({ complexity: Number.MAX_VALUE }, Number.MAX_VALUE),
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
        expect(() =>
          estimateMutation({ complexity: -offset }, offset + extra),
        ).toThrow("Field complexity must be a finite non-negative number.");
      },
    ),
  );
});
