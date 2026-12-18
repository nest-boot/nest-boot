import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { Logger, NotFoundException } from "@nestjs/common";
import {
  buildSchema,
  type FieldNode,
  type GraphQLResolveInfo,
  isInterfaceType,
  isObjectType,
  parse,
  visit,
} from "graphql";

import { SUBSCRIPTION_EXECUTIONS } from "#engine/graphql/subscription-execution-hooks.js";

import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";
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
    new GraphQLExceptionFilter(new Logger(), { debug: false }),
  );
  const type = schema.getType("Report");
  const parentType = schema.getType("Detailed");
  assert(isInterfaceType(type) && isObjectType(parentType));
  const nodes: FieldNode[] = [];
  visit(parse("query($size: Int) { report { rows(size: $size) } }"), {
    Field: (node) => {
      nodes.push(node);
    },
  });
  const node = nodes[1];
  const plan = new OperationArguments(schema);
  const original = {
    node,
    type,
    field: type.getFields().rows,
    args: { size: 1 },
  };
  expect(plan.required).toBe(false);
  expect(plan.variants(original)).toEqual([original]);
  expect(plan.variants(original)).toEqual([original]);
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
  expect(
    plan
      .variants(original)
      .map(({ args }) => args.size)
      .sort(),
  ).toEqual([3, 6]);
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
