import type { ListSize } from "@nest-boot/graphql";
import * as fc from "fast-check";
import {
  buildSchema,
  GraphQLInt,
  GraphQLObjectType,
  isObjectType,
} from "graphql";

import { createFieldCostCalculator } from "./create-field-cost-calculator.util.js";

const { estimateFieldCost, measureFieldCost } = createFieldCostCalculator(0);

const book = new GraphQLObjectType({
  name: "Book",
  fields: { id: { type: GraphQLInt } },
});

/**
 * @param extensions Field metadata on the executable schema.
 * @param childCost Cost of the selected book fields.
 * @returns Estimated cost of the root mutation.
 */
function estimateMutation(
  extensions: Record<string, unknown>,
  childCost: number,
) {
  const type = new GraphQLObjectType({
    name: "Mutation",
    fields: { publish: { type: book, extensions } },
  });
  const field = type.getFields().publish;
  return estimateFieldCost({ field, args: {}, childCost }, true);
}

it("charges the fixed mutation base even with zero field cost", () => {
  expect(estimateMutation({ cost: 0 }, 3)).toBe(13);
});

it("rejects totals above the safe integer boundary including the mutation base", () => {
  const max = Number.MAX_SAFE_INTEGER;
  expect(estimateMutation({ cost: max - 11 }, 1)).toBe(max);
  expect(() => estimateMutation({ cost: max - 10 }, 1)).toThrow(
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
          estimateMutation({ cost: -offset }, offset + extra),
        ).toThrow("Field cost must be a non-negative safe integer.");
      },
    ),
  );
});

/**
 * @param weight Declared cost of one entry.
 * @param listSize Pagination rules for both forms of list.
 * @returns Fields on the test schema.
 */
function fixture(weight: number, listSize: ListSize) {
  const schema = buildSchema(`
    type Query { page: Page!, rows: [Entry!]! }
    type Page { items: [Entry!]!, pageInfo: Entry! }
    type Entry { id: ID! }
  `);
  const entry = schema.getType("Entry");
  const page = schema.getType("Page");
  const root = schema.getQueryType();
  assert(isObjectType(entry) && isObjectType(page) && root);
  entry.extensions = { cost: weight };
  const fields = root.getFields();
  fields.page.extensions = {
    cost: 2,
    listSize: { ...listSize, sizedFields: ["items"] },
  };
  fields.rows.extensions = { cost: 2, listSize };
  const items = page.getFields().items;
  items.extensions = { cost: 0 };
  return { items, rows: fields.rows, page: fields.page };
}

it("rejects fractional row weights even when the list total would be an integer", async () => {
  await fc.assert(
    fc.property(
      fc.nat(1000),
      fc.integer({ min: 1, max: 50 }),
      (base, pairs) => {
        const { rows: field } = fixture(base + 0.5, { assumedSize: 2 * pairs });
        expect(() =>
          estimateFieldCost({ field, args: {}, childCost: 0 }, false),
        ).toThrow(
          expect.objectContaining({
            extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
          }),
        );
      },
    ),
  );
});

it("charges materialized items once independently of selected aliases, and each selected child per returned row", async () => {
  await fc.assert(
    fc.property(
      fc.nat(8),
      fc.nat(12),
      fc.nat(5),
      fc.nat(4),
      fc.nat(5),
      (weight, requested, missing, aliases, childCost) => {
        const { page, items } = fixture(weight, { slicingArguments: ["last"] });
        const args = { last: requested };
        const parent = { field: page, args };
        const selection = estimateFieldCost(
          { field: items, args: {}, childCost, parent },
          false,
        );
        const total = estimateFieldCost(
          { ...parent, childCost: aliases * selection },
          false,
        );
        const rows = Array.from(
          { length: Math.max(0, requested - missing) },
          () => ({}),
        );
        const measured = measureFieldCost(
          { ...parent, result: { items: rows } },
          false,
        );
        expect(total).toBe(2 + requested * (weight + aliases * childCost));
        expect(measured).toBe(2 + rows.length * weight);
      },
    ),
  );
});

it.each([
  [{ assumedSize: 4 }, {}, 4],
  [{ slicingArguments: ["first"], requireOneSlicingArgument: false }, {}, 1],
  [{ slicingArguments: ["keys"] }, { keys: ["a", "b"] }, 2],
  [{ slicingArguments: ["keys"] }, { keys: [] }, 0],
  [{ slicingArguments: ["first", "last"] }, { first: null, last: 3 }, 3],
  [
    { slicingArguments: ["first", "last"], requireOneSlicingArgument: false },
    { first: 1, last: 5 },
    5,
  ],
  [{ slicingArguments: ["first"], assumedSize: 3 }, {}, 3],
] as const)("uses the declared list size %o with %o", (size, args, count) => {
  const { rows: field } = fixture(2, size);
  expect(estimateFieldCost({ field, args, childCost: 3 }, false)).toBe(
    2 + count * 5,
  );
  expect(measureFieldCost({ field, args, result: [{}] }, false)).toBe(4);
});

it("rejects negative slicing arguments before taking the largest limit", async () => {
  const { rows: field } = fixture(1, {
    slicingArguments: ["first", "last"],
    requireOneSlicingArgument: false,
  });
  await fc.assert(
    fc.property(fc.integer({ max: -1 }), fc.nat(100), (first, last) => {
      expect(() =>
        estimateFieldCost(
          { field, args: { first, last }, childCost: 0 },
          false,
        ),
      ).toThrow(
        expect.objectContaining({
          extensions: { code: "BAD_USER_INPUT", http: { status: 400 } },
        }),
      );
    }),
  );
});

it.each([{}, { first: 1, last: 2 }])(
  "requires a single slicing argument by default for %o",
  (args) => {
    const { rows: field } = fixture(1, { slicingArguments: ["first", "last"] });
    expect(() =>
      estimateFieldCost({ field, args, childCost: 0 }, false),
    ).toThrow("exactly one");
  },
);

it("keeps the invocation cost when a nullable list returns no rows", () => {
  const { rows, page } = fixture(3, { assumedSize: 4 });
  expect(measureFieldCost({ field: rows, args: {}, result: null }, false)).toBe(
    2,
  );
  expect(measureFieldCost({ field: page, args: {}, result: null }, false)).toBe(
    2,
  );
  expect(
    measureFieldCost({ field: page, args: {}, result: { items: null } }, false),
  ).toBe(2);
});

it("leaves non-array iterables unmeasured", () => {
  const { rows: field } = fixture(3, { assumedSize: 4 });
  expect(
    measureFieldCost({ field, args: {}, result: new Set([{}]) }, false),
  ).toBeUndefined();
});
