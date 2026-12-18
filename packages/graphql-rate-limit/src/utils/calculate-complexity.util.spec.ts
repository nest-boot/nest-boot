import { OperationArguments } from "@nest-boot/graphql";
import {
  buildSchema,
  getOperationAST,
  getVariableValues,
  parse,
  validate,
} from "graphql";

import { calculateComplexity } from "./calculate-complexity.util.js";

const schema = buildSchema(`
  directive @complexity(value: Int!, multipliers: [String!]) on FIELD_DEFINITION
  interface Entry { name: String, next: Entry }
  type Note implements Entry {
    name: String @complexity(value: 2)
    next: Entry
    text: String @complexity(value: 6)
  }
  type Book implements Entry {
    name: String @complexity(value: 7)
    next: Entry
    pages: Int @complexity(value: 3)
  }
  union Result = Book | Note
  input Filter { copies: Int, ids: [ID!] }
  enum Format { PDF HTML }
  type Query {
    entry: Entry
    result: Result
    format: Format
    print(filter: Filter): Entry @complexity(value: 3, multipliers: ["filter.copies", "filter.ids"])
  }
`);

const estimate = (source: string, inputs = {}) => {
  const document = parse(source, { noLocation: true });
  expect(validate(schema, document)).toEqual([]);
  const operation = getOperationAST(document);
  assert(operation);
  const { coerced } = getVariableValues(
    schema,
    operation.variableDefinitions ?? [],
    inputs,
  );
  assert(coerced);
  return calculateComplexity(
    schema,
    document,
    operation,
    coerced,
    new OperationArguments(),
    1,
  );
};

it("combines overlapping interface and union fragments only within each runtime type", () => {
  const cost = estimate(`
    { result {
      ...details
      ... on Note { name text }
      ... on Book { pages }
    } }
    fragment details on Entry {
      name
      next { name ... on Note { text } }
    }
  `);
  // The nested Note costs 2 + 6. The outer Book costs 7 + 3 plus its next field.
  expect(cost).toBe(1 + 7 + 3 + 1 + 8);
});

it("merges response keys across fragments but charges repeated aliases separately", () => {
  const source = `
    query Reports($show: Boolean! = false) {
      entry { name }
      ...more
      other: entry @include(if: $show) { name }
      ... @skip(if: $show) { format }
    }
    fragment more on Query { entry { name ... on Note { text } } }
  `;
  expect(estimate(source)).toBe(10);
  expect(estimate(source, { show: true })).toBe(17);
});

it("keeps distinct merged children when a shared fragment supplies the first field", () => {
  const cost = estimate(`
    {
      a: entry { ...shared }
      b: entry { ...shared next { ... on Book { pages } } }
    }
    fragment shared on Entry { next { name } }
  `);
  expect(cost).toBe(1 + 1 + 7 + (1 + 1 + 7 + 3));
});

it("uses defaulted nested arguments and array lengths in directive multipliers", () => {
  const source = `
    query Print($filter: Filter = { copies: 2, ids: ["A", "B", "C"] }) {
      print(filter: $filter) { name }
    }
  `;
  expect(estimate(source)).toBe((3 + 7) * 2 * 3);
  expect(estimate(source, { filter: { copies: 4 } })).toBe(40);
  expect(estimate(source, { filter: { ids: [] } })).toBe(0);
  expect(() => estimate(source, { filter: { copies: -1 } })).toThrow(
    "non-negative",
  );
});

it("handles introspection fields with no schema AST and ignores aliased type names", () => {
  expect(
    estimate('{ __type(name: "Entry") { name kind as: __typename } }'),
  ).toBe(3);
});

it("reuses recursive abstract subtrees without discounting their parents", () => {
  const children = "next { ".repeat(18) + "name" + " }".repeat(18);
  expect(estimate(`{ entry { ${children} } }`)).toBe(1 + 18 + 7);
});

it("limits analysis even if all fields are free and merge into one response key", () => {
  const document = parse(`{ ${"__typename ".repeat(10_001)} }`);
  const operation = getOperationAST(document);
  assert(operation);
  expect(() =>
    calculateComplexity(
      schema,
      document,
      operation,
      {},
      new OperationArguments(),
      0,
    ),
  ).toThrow("analysis limit");
});
