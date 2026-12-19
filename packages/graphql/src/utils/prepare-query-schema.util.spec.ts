import { MapperKind, mapSchema } from "@graphql-tools/utils";
import * as fc from "fast-check";
import {
  buildSchema,
  graphql,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
  graphqlSync,
} from "graphql";

import { prepareQuerySchema } from "./prepare-query-schema.util.js";
import { setExecutionHooks } from "./set-execution-hooks.util.js";
import { withFieldArgsTransform } from "./with-field-args-transform.util.js";

it("adds arguments and prepares executable fields without changing the source schema", async () => {
  const resolve = vi.fn(
    (_source: unknown, args: Record<string, string>) =>
      args.value ?? "original",
  );
  const schema = new GraphQLSchema({
    query: new GraphQLObjectType({
      name: "Query",
      fields: {
        greeting: {
          type: GraphQLString,
          resolve,
        },
      },
    }),
  });
  const original = schema.getQueryType()?.getFields().greeting;
  expect(original).toBeDefined();
  Object.freeze(original?.args);
  Object.freeze(original);
  const configured = mapSchema(schema, {
    [MapperKind.QUERY_ROOT_FIELD]: (field) =>
      withFieldArgsTransform(
        withFieldArgsTransform(
          { ...field, args: { ...field.args, value: { type: GraphQLString } } },
          async (args) => ({ ...args, value: "first" }),
        ),
        (args) => ({ ...args, value: String(args.value) + "-second" }),
      ),
  });
  const mapped = prepareQuerySchema(configured);
  expect(
    mapped
      .getQueryType()
      ?.getFields()
      .greeting.args.map((arg) => arg.name),
  ).toEqual(["value"]);
  expect(
    await graphql({ schema: mapped, source: '{ greeting(value: "request") }' }),
  ).toEqual({ data: { greeting: "first-second" } });
  const context = {};
  const complete = vi.fn();
  setExecutionHooks(context, { onField: () => ({ complete }) });
  await graphql({
    schema: mapped,
    source: "{ greeting }",
    contextValue: context,
  });
  expect(complete).toHaveBeenCalledWith("first-second", {
    value: "first-second",
  });
  expect(original?.args).toEqual([]);
  expect(original?.resolve).toBe(resolve);
  expect(await graphql({ schema, source: "{ greeting }" })).toEqual({
    data: { greeting: "original" },
  });
});

it("keeps plain fields synchronous while mapping thrown errors", () => {
  const schema = prepareQuerySchema(
    new GraphQLSchema({
      query: new GraphQLObjectType({
        name: "Query",
        fields: {
          plain: { type: GraphQLString, resolve: () => "plain" },
          failed: {
            type: GraphQLString,
            resolve: () => {
              throw new Error("private");
            },
          },
        },
      }),
    }),
    false,
  );
  const result = graphqlSync({ schema, source: "{ plain failed }" });
  expect(result.data).toEqual({ plain: "plain", failed: null });
  expect(result.errors).toMatchObject([
    { path: ["failed"], message: "Internal server error" },
  ]);
});

it("isolates nested variable values shared by aliases", async () => {
  const schema = prepareQuerySchema(
    buildSchema(`
      input Batch { values: [Int!]! }
      type Query { count(batches: [Batch!]!): Int! }
    `),
  );
  const batches = fc.array(
    fc.record({ values: fc.array(fc.integer(), { maxLength: 6 }) }),
    { maxLength: 6 },
  );
  await fc.assert(
    fc.property(batches, (input) => {
      const count = input.flatMap((batch) => batch.values).length;
      const result = graphqlSync({
        schema,
        source: `query($input: [Batch!]!) {
          first: count(batches: $input)
          second: count(batches: $input)
        }`,
        variableValues: { input },
        rootValue: {
          count({ batches }: { batches: { values: number[] }[] }) {
            return batches.reduce(
              (sum, batch) => sum + batch.values.splice(0).length,
              0,
            );
          },
        },
      });
      expect(result).toEqual({ data: { first: count, second: count } });
    }),
  );
});
