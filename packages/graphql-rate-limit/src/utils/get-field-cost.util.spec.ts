import type { ListSize } from "@nest-boot/graphql";
import * as fc from "fast-check";
import {
  buildSchema,
  GraphQLInt,
  GraphQLObjectType,
  isObjectType,
} from "graphql";

import { getFieldCost } from "./get-field-cost.util.js";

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
  return getFieldCost({ field, args: {}, childCost }, true, 0);
}

it("charges the fixed mutation base even with zero field cost", () => {
  expect(estimateMutation({ cost: 0 }, 3)).toBe(13);
});

it("rejects overflow when adding finite field and child costs", () => {
  expect(() =>
    estimateMutation({ cost: Number.MAX_VALUE }, Number.MAX_VALUE),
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
          estimateMutation({ cost: -offset }, offset + extra),
        ).toThrow("Field cost must be a finite non-negative number.");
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
        const selection = getFieldCost(
          { field: items, args: {}, childCost, parent },
          false,
          0,
        );
        const total = getFieldCost(
          { ...parent, childCost: aliases * selection },
          false,
          0,
        );
        const rows = Array.from(
          { length: Math.max(0, requested - missing) },
          () => ({}),
        );
        const measured = getFieldCost(
          { ...parent, result: { items: rows } },
          false,
          0,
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
  expect(getFieldCost({ field, args, childCost: 3 }, false, 0)).toBe(
    2 + count * 5,
  );
  expect(getFieldCost({ field, args, result: [{}] }, false, 0)).toBe(4);
});

it.each([{}, { first: 1, last: 2 }])(
  "requires a single slicing argument by default for %o",
  (args) => {
    const { rows: field } = fixture(1, { slicingArguments: ["first", "last"] });
    expect(() => getFieldCost({ field, args, childCost: 0 }, false, 0)).toThrow(
      "exactly one",
    );
  },
);

it("rejects a sized field that is not a list", () => {
  const { page } = fixture(1, { assumedSize: 2 });
  page.extensions = { listSize: { assumedSize: 2, sizedFields: ["pageInfo"] } };
  expect(() =>
    getFieldCost({ field: page, args: {}, childCost: 0 }, false, 0),
  ).toThrow("Expected a list field at Page.pageInfo");
});

it("keeps the invocation cost when a nullable list returns no rows", () => {
  const { rows: field } = fixture(3, { assumedSize: 4 });
  expect(getFieldCost({ field, args: {}, result: null }, false, 0)).toBe(2);
});
