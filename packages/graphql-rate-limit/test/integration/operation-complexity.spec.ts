import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { type Complexity, OperationArguments } from "@nest-boot/graphql";
import * as fc from "fast-check";
import {
  buildSchema,
  getOperationAST,
  getVariableValues,
  parse,
  validate,
} from "graphql";

import { estimateFieldCost } from "../../src/utils/estimate-field-cost.util.js";

const costs: Record<string, Complexity> = {
  "Note.name": 2,
  "Note.text": 6,
  "Book.name": 7,
  "Book.pages": 3,
  "Query.print": ({ args, childComplexity }) => {
    const filter = args.filter as { copies?: number; ids?: string[] };
    return (
      (3 + childComplexity) * (filter.copies ?? 1) * (filter.ids?.length ?? 1)
    );
  },
};

const schema = mapSchema(
  buildSchema(`
  interface Entry { name: String, next: Entry }
  type Note implements Entry {
    name: String
    next: Entry
    text: String
  }
  type Book implements Entry {
    name: String
    next: Entry
    pages: Int
  }
  union Result = Book | Note
  input Filter { copies: Int, ids: [ID!] }
  enum Format { PDF HTML }
  type Query {
    entry: Entry
    result: Result
    format: Format
    print(filter: Filter): Entry
  }
`),
  {
    [MapperKind.OBJECT_FIELD]: (field, name, parent) => ({
      ...field,
      extensions: { complexity: costs[`${parent}.${name}`] },
    }),
  },
);

const estimate = (source: string, inputs = {}) => {
  const document = parse(source, { noLocation: true });
  expect(validate(schema, document)).toEqual([]);
  const operation = getOperationAST(document);
  assert(operation);
  const { variableValues } = getVariableValues(
    schema,
    operation.variableDefinitions ?? [],
    inputs,
  );
  assert(variableValues);
  return new OperationArguments().analyze(
    schema,
    document,
    operation,
    variableValues,
    (input, mutation) => estimateFieldCost(input, mutation, 1),
  );
};

it("prices a nested interface independently of the outer concrete type", () => {
  // A Book can point to a Note even though only the Book has the costly name.
  expect(estimate("{ entry { name next { ... on Note { text } } } }")).toBe(
    1 + 7 + 1 + 6,
  );
});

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

it("charges each active alias once for the most expensive concrete selection", async () => {
  const aliases = ["a", "b", "c"] as const;
  const selection = fc.record({
    alias: fc.constantFrom(...aliases),
    field: fc.constantFrom("name", "text", "pages"),
    include: fc.boolean(),
  });
  await fc.assert(
    fc.property(
      fc.array(selection, { minLength: 1, maxLength: 12 }),
      (selections) => {
        const fields = selections.map(({ alias, field, include }) => {
          const fragment =
            field === "name" ? "Entry" : field === "text" ? "Note" : "Book";
          return `${alias}: entry @include(if: ${String(include)}) { ... on ${fragment} { ${field} } }`;
        });

        // Compute the two concrete costs independently of GraphQL field collection.
        let expected = 0;
        for (const key of aliases) {
          const selected = selections
            .filter((s) => s.include && s.alias === key)
            .map((s) => s.field);
          if (!selected.length) {
            continue;
          }
          const note =
            (selected.includes("name") ? 2 : 0) +
            (selected.includes("text") ? 6 : 0);
          const book =
            (selected.includes("name") ? 7 : 0) +
            (selected.includes("pages") ? 3 : 0);
          expected += 1 + Math.max(note, book);
        }
        expect(estimate(`{ ${fields.join(" ")} }`)).toBe(expected);
      },
    ),
  );
});

it("prices nested arguments equally for variables and literals", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 12 }),
      fc.array(fc.integer({ min: 0, max: 100 }), { maxLength: 12 }),
      (copies, ids) => {
        const literal = `{ print(filter: { copies: ${String(copies)}, ids: ${JSON.stringify(ids)} }) { name } }`;
        const variable =
          "query ($filter: Filter!) { print(filter: $filter) { name } }";
        const expected = (3 + 7) * copies * ids.length;
        expect(estimate(literal)).toBe(expected);
        expect(estimate(variable, { filter: { copies, ids } })).toBe(expected);
      },
    ),
  );
});

it("uses defaulted nested arguments and array lengths in an estimator", () => {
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

it("counts free fields merged into one response key up to the analysis limit", () => {
  const analyze = (count: number) => {
    const document = parse(`{ ${"__typename ".repeat(count)} }`);
    const operation = getOperationAST(document);
    assert(operation);
    return new OperationArguments().analyze(
      schema,
      document,
      operation,
      { sources: {}, coerced: {} },
      (input, mutation) => estimateFieldCost(input, mutation, 0),
    );
  };

  expect(analyze(10_000)).toBe(0);
  expect(() => analyze(10_001)).toThrow(
    expect.objectContaining({
      name: "GraphQLError",
      message: expect.stringContaining("analysis limit"),
      extensions: { code: "TOO_MANY_REQUESTS", http: { status: 429 } },
    }),
  );
});

it("charges shared recursive selections once per alias at every depth", async () => {
  interface Selection {
    source: string;
    cost: number;
  }
  const { selection } = fc.letrec<{ selection: Selection }>((tie) => ({
    selection: fc.oneof(
      { maxDepth: 5 },
      fc.constant({
        source: "name ... on Note { text } ... on Book { pages }",
        cost: 10,
      }),
      fc.tuple(tie("selection"), fc.boolean()).map(([child, include]) => ({
        source: `next { ${child.source} } other: next @include(if: ${String(include)}) { ${child.source} }`,
        cost: (include ? 2 : 1) * (1 + child.cost),
      })),
    ),
  }));
  await fc.assert(
    fc.property(selection, ({ source, cost }) => {
      const query = `{ entry { ...part ...part } } fragment part on Entry { ${source} }`;
      expect(estimate(query)).toBe(1 + cost);
    }),
  );
});
