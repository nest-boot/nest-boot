import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { NotFoundException } from "@nestjs/common";
import * as fc from "fast-check";
import {
  buildSchema,
  type FieldNode,
  getVariableValues,
  type GraphQLResolveInfo,
  isObjectType,
  Kind,
  parse,
  visit,
} from "graphql";

import { EXECUTIONS } from "./execution-hooks.js";
import { PREPARED_ARGS_EXTENSION } from "./graphql.constants.js";
import { OperationArguments } from "./operation-arguments.js";
import { prepareQuerySchema } from "./utils/prepare-query-schema.util.js";
import { setExecutionHooks } from "./utils/set-execution-hooks.util.js";
import { withFieldArgsTransform } from "./utils/with-field-args-transform.util.js";

it("shares a transform across repeated selections but isolates concrete fields and executions", async () => {
  const transform = vi.fn(async (args: Readonly<Record<string, unknown>>) => ({
    ...args,
    size: Number(args.size) * 2,
  }));
  const schema = prepareQuerySchema(
    mapSchema(
      buildSchema(`
      type Query { report: Report }
      interface Report { rows(size: Int): Int }
      type Detailed implements Report { rows(size: Int): Int }
      type Simple implements Report { rows(size: Int): Int }
    `),
      {
        [MapperKind.OBJECT_FIELD]: (field, name, type) =>
          type === "Detailed" && name === "rows"
            ? withFieldArgsTransform(field, transform)
            : undefined,
      },
    ),
    false,
  );
  const simple = schema.getType("Simple");
  const parentType = schema.getType("Detailed");
  assert(isObjectType(simple) && isObjectType(parentType));
  const nodes: FieldNode[] = [];
  const doc = parse("query($size: Int) { report { rows(size: $size) } }");
  const operation = doc.definitions[0];
  assert(operation.kind === Kind.OPERATION_DEFINITION);
  const variables = (size: number) => {
    const result = getVariableValues(
      schema,
      operation.variableDefinitions ?? [],
      { size },
    );
    assert(result.variableValues);
    return result.variableValues;
  };
  visit(doc, {
    Field: (node) => {
      nodes.push(node);
    },
  });
  const node = nodes[1];
  const plan = new OperationArguments();
  const simpleInfo = {
    parentType: simple,
    fieldNodes: [node],
    fieldName: "rows",
  } as unknown as GraphQLResolveInfo;
  expect(plan.getPrepared(simpleInfo)).toBeUndefined();
  const get = (type: typeof parentType) =>
    plan.get(type.getFields().rows, [node], variables(3));
  expect(get(simple)).toEqual({ size: 3 });
  expect(plan.required).toBe(false);
  plan.analyze(schema, doc, operation, variables(3));
  expect(get(parentType)).toEqual({ size: 3 });
  expect(plan.required).toBe(true);

  const context = {};
  const info = { ...simpleInfo, parentType };
  const load = async (size: number) =>
    await plan.prepare(context, variables(size));
  expect(await load(3)).toBe(true);
  expect(transform).toHaveBeenCalledOnce();
  expect(get(simple)).toEqual({ size: 3 });
  expect(plan.getPrepared(simpleInfo)).toBeUndefined();
  const cost = plan.analyze(
    schema,
    doc,
    operation,
    variables(3),
    ({ args, childComplexity }) => Number(args.size ?? 1) + childComplexity,
  );
  expect(cost).toBe(7);
  expect(get(parentType)).toEqual({ size: 6 });
  expect(plan.getPrepared(info)).toEqual({ size: 6 });
  expect(plan.getPrepared({ ...info, fieldNodes: [nodes[0]] })).toBeUndefined();
  transform.mockRejectedValueOnce(new Error("sensitive details"));
  await expect(load(4)).rejects.toThrow("Internal server error");
  transform.mockRejectedValueOnce(new NotFoundException("Unknown view"));
  await expect(load(4)).rejects.toMatchObject({
    extensions: { http: { status: 404 }, code: "NOT_FOUND" },
  });
  expect(await load(5)).toBe(true);
  expect(plan.getPrepared(info)).toEqual({ size: 10 });
  EXECUTIONS.set(context, { closed: true });
  expect(await load(6)).toBe(false);
});

const noVariables = { sources: {}, coerced: {} };

it("copies nested input lists for a resolver without cloning object-valued enum members", async () => {
  const schema = buildSchema(`
    enum Owner { USER }
    input Filter { owners: [Owner!]! }
    type Query { search(filter: Filter!): String }
  `);
  const query = schema.getQueryType();
  assert(query);
  const owner = { name: "user" };
  const filter = { owners: [owner] };
  const search = query.getFields().search;
  const prepare = vi.fn(async () => ({ filter }));
  search.extensions = { [PREPARED_ARGS_EXTENSION]: prepare };
  search.resolve = (_, args) => {
    const input = args.filter as typeof filter;
    expect(input.owners[0]).toBe(owner);
    input.owners.pop();
    return "ok";
  };
  const parentType = prepareQuerySchema(schema).getQueryType();
  assert(parentType);
  const field = parentType.getFields().search;
  const node = parse("{ search(filter: { owners: [USER] }) }").definitions[0];
  assert(node.kind === Kind.OPERATION_DEFINITION);
  const selection = node.selectionSet.selections[0];
  assert(selection.kind === Kind.FIELD);
  const plan = new OperationArguments();
  plan.get(field, [selection], noVariables);
  await plan.prepare({}, noVariables);
  const info = {
    fieldNodes: [selection],
    fieldName: "search",
    getAbortSignal: () => undefined,
    parentType,
  } as unknown as GraphQLResolveInfo;
  const context = {};
  const complete = vi.fn();
  EXECUTIONS.set(context, { fields: plan });
  setExecutionHooks(context, {
    onField: () => ({ complete }),
  });
  assert(field.resolve);
  expect(await field.resolve(null, {}, context, info)).toBe("ok");
  expect(prepare).toHaveBeenCalledOnce();
  expect(complete).toHaveBeenCalledWith("ok", { filter: { owners: [owner] } });
  expect(filter.owners).toEqual([owner]);
});

it("shares prepared arguments only across identical ordered field selections", async () => {
  const schema = buildSchema("type Query { score: Int }");
  const parentType = schema.getQueryType();
  assert(parentType);
  const field = parentType.getFields().score;
  const nodes: FieldNode[] = [];
  visit(parse("{ score score score score score }"), {
    Field: (node) => {
      nodes.push(node);
    },
  });
  const transform = vi.fn(
    async (
      _args: unknown,
      { fieldNodes }: Pick<GraphQLResolveInfo, "fieldNodes">,
    ) => ({
      positions: fieldNodes.map((node) => nodes.indexOf(node)),
    }),
  );
  field.extensions = { [PREPARED_ARGS_EXTENSION]: transform };
  const reordered = [
    [1, 2],
    [2, 1],
    [1, 2],
  ];
  await fc.assert(
    fc.property(
      fc.array(fc.uniqueArray(fc.integer({ min: 1, max: 4 })), {
        minLength: 2,
        maxLength: 6,
      }),
      async (tails) => {
        transform.mockClear();
        const plan = new OperationArguments();
        const groups = tails.map((tail) => [0, ...tail]);
        for (const group of groups) {
          plan.get(
            field,
            group.map((i) => nodes[i]),
            noVariables,
          );
        }
        await plan.prepare({}, noVariables);
        expect(transform).toHaveBeenCalledTimes(
          new Set(groups.map(String)).size,
        );
        for (const positions of groups) {
          const fieldNodes = positions.map((i) => nodes[i]);
          const info = {
            parentType,
            fieldName: "score",
            fieldNodes,
          } as unknown as GraphQLResolveInfo;
          expect(plan.get(field, fieldNodes, noVariables)).toEqual({
            positions,
          });
          expect(plan.getPrepared(info)).toEqual({ positions });
        }
      },
    ),
    { numRuns: 30, examples: [[reordered]] },
  );
});

it("does not register or price a transform when its own arguments cannot be coerced", () => {
  const schema = buildSchema("type Query { score(factor: Int!): Int }");
  const query = schema.getQueryType();
  assert(query);
  query.getFields().score.extensions = { [PREPARED_ARGS_EXTENSION]: vi.fn() };
  const document = parse("query ($factor: Int = 1) { score(factor: $factor) }");
  const operation = document.definitions[0];
  assert(operation.kind === Kind.OPERATION_DEFINITION);
  const { variableValues } = getVariableValues(
    schema,
    operation.variableDefinitions ?? [],
    { factor: null },
  );
  assert(variableValues);
  const plan = new OperationArguments();
  const estimate = vi.fn(() => 5);
  expect(
    plan.analyze(schema, document, operation, variableValues, estimate),
  ).toBe(0);
  expect(estimate).not.toHaveBeenCalled();
  expect(plan.required).toBe(false);
});

it("prices shared child selections with the concrete parent's prepared arguments", async () => {
  const schema = buildSchema(`
    type Query { owner: Owner }
    interface Owner { page(first: Int): Page }
    type Small implements Owner { page(first: Int): Page }
    type Large implements Owner { page(first: Int): Page }
    type Page { rows: [Int] }
  `);
  const large = schema.getType("Large");
  assert(isObjectType(large));
  large.getFields().page.extensions = {
    [PREPARED_ARGS_EXTENSION]: () => ({ first: 5 }),
  };
  const document = parse("{ owner { page(first: 1) { rows } } }");
  const operation = document.definitions[0];
  assert(operation.kind === Kind.OPERATION_DEFINITION);
  const plan = new OperationArguments();
  const price = () =>
    plan.analyze(
      schema,
      document,
      operation,
      noVariables,
      ({ field, parentArgs, childComplexity }) =>
        field.name === "rows" ? Number(parentArgs.first) : childComplexity,
    );
  expect(price()).toBe(1);
  await plan.prepare({}, noVariables);
  expect(price()).toBe(5);
});
