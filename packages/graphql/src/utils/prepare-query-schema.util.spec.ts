import { MapperKind, mapSchema } from "@graphql-tools/utils";
import {
  graphql,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
  graphqlSync,
} from "graphql/index.js";

import { prepareQuerySchema } from "./prepare-query-schema.util.js";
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
