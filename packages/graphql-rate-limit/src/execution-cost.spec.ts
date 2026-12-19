import type { Complexity, CostEstimator } from "@nest-boot/graphql";
import * as fc from "fast-check";
import {
  buildSchema,
  defaultFieldResolver,
  execute,
  isObjectType,
  parse,
} from "graphql";

import { ExecutionCost } from "./execution-cost.js";

it.each([
  { operation: "query", base: 0 },
  { operation: "mutation", base: 10 },
])(
  "aggregates each list instance under its own $operation parent",
  async ({ operation, base }) => {
    const schema = buildSchema(`
    type Query { groups(weight: Int!): [Group!]! }
    type Mutation { groups(weight: Int!): [Group!]! }
    type Group { rows: [Row!]! }
    type Row { value: Int! }
  `);
    const group = schema.getType("Group");
    assert(isObjectType(group));
    // A minimum per group distinguishes an empty list from a missing group.
    const complexity: CostEstimator = ({ parentArgs, childComplexity }) =>
      Number(parentArgs.weight) * Math.max(1, childComplexity);
    group.getFields().rows.extensions = { complexity };
    const root =
      operation === "mutation"
        ? schema.getMutationType()
        : schema.getQueryType();
    assert(root);
    const groupCost: Complexity<unknown[]> = {
      estimate: ({ childComplexity }) => 6 * (1 + childComplexity),
      actual: ({ result, childComplexity }) =>
        (result?.length ?? 0) + childComplexity,
    };
    root.getFields().groups.extensions = { complexity: groupCost };
    const document = parse(`${operation} {
    a: groups(weight: 2) { ...Rows }
    b: groups(weight: 3) { ...Rows }
  }
  fragment Rows on Group { rows { value } }`);

    await fc.assert(
      fc.property(fc.array(fc.nat(5), { maxLength: 6 }), async (sizes) => {
        const cost = new ExecutionCost(1);
        const groups = sizes.map((length) => ({
          rows: Array.from({ length }, () => ({ value: 1 })),
        }));
        const result = await execute({
          schema,
          document,
          rootValue: { groups },
          fieldResolver(source, args, context, info) {
            const value: unknown = defaultFieldResolver(
              source,
              args,
              context,
              info,
            );
            cost.complete(info, value, args);
            return value;
          },
        });
        expect(result.errors).toBeUndefined();
        const rows = sizes.reduce((sum, size) => sum + (size || 1), 0);
        expect(cost.finish()).toBe(2 * (base + sizes.length) + 5 * rows);
      }),
      { numRuns: 30, examples: [[[]], [[0, 3, 5]]] },
    );
  },
);
