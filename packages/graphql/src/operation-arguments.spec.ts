import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { NotFoundException } from "@nestjs/common";
import {
  buildSchema,
  type FieldNode,
  type GraphQLResolveInfo,
  isObjectType,
  Kind,
  parse,
  visit,
} from "graphql";

import { SUBSCRIPTION_EXECUTIONS } from "#engine/graphql/subscription-execution-hooks.js";

import { PREPARED_ARGS_EXTENSION } from "./graphql.constants.js";
import { OperationArguments } from "./operation-arguments.js";
import { prepareQuerySchema } from "./utils/prepare-query-schema.util.js";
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
  visit(parse("query($size: Int) { report { rows(size: $size) } }"), {
    Field: (node) => {
      nodes.push(node);
    },
  });
  const node = nodes[1];
  const plan = new OperationArguments();
  const get = (type: typeof parentType) =>
    plan.get(type.getFields().rows, [node], { size: 3 });
  expect(get(simple)).toEqual({ size: 3 });
  expect(plan.required).toBe(false);
  expect(get(parentType)).toEqual({ size: 3 });
  expect(get(parentType)).toEqual({ size: 3 });
  expect(plan.required).toBe(true);

  const context = {};
  const info = {
    parentType,
    fieldNodes: [node],
    fieldName: "rows",
  } as unknown as GraphQLResolveInfo;
  const load = async (size: number) => await plan.prepare(context, { size });
  expect(await load(3)).toBe(true);
  expect(transform).toHaveBeenCalledOnce();
  expect(get(simple)).toEqual({ size: 3 });
  expect(get(parentType)).toEqual({ size: 6 });
  expect(plan.bind(info, {})).toEqual({ size: 6 });
  expect(plan.bind({ ...info, fieldNodes: [nodes[0]] }, { size: 1 })).toEqual({
    size: 1,
  });
  transform.mockRejectedValueOnce(new Error("sensitive details"));
  await expect(load(4)).rejects.toThrow("Internal server error");
  transform.mockRejectedValueOnce(new NotFoundException("Unknown view"));
  await expect(load(4)).rejects.toMatchObject({
    extensions: { http: { status: 404 }, code: "NOT_FOUND" },
  });
  expect(await load(5)).toBe(true);
  expect(plan.bind(info, {})).toEqual({ size: 10 });
  SUBSCRIPTION_EXECUTIONS.set(context, { cancelled: true });
  expect(await load(6)).toBe(false);
});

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
  search.extensions = { [PREPARED_ARGS_EXTENSION]: async () => ({ filter }) };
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
  plan.get(field, [selection], {});
  await plan.prepare({}, {});
  const info = {
    fieldNodes: [selection],
    fieldName: "search",
    parentType,
  } as unknown as GraphQLResolveInfo;
  const priced = plan.bind(info, {});
  assert(field.resolve);
  expect(await field.resolve(null, {}, {}, info)).toBe("ok");
  expect(priced.filter).toEqual({ owners: [owner] });
});
