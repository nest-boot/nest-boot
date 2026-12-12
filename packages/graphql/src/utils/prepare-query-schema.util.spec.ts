import { Logger } from "@nestjs/common";
import {
  graphql,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
} from "graphql/index.js";

import { RETURN_TYPE_FOR_COMPLEXITY } from "../constants/field-complexity-defaults.constants.js";
import { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
import type { GraphQLQueryFieldFeature } from "../graphql-query-field-feature.js";
import { configureQuerySchema } from "./configure-query-schema.util.js";
import { prepareQuerySchema } from "./prepare-query-schema.util.js";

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
          extensions: { [RETURN_TYPE_FOR_COMPLEXITY]: () => String },
        },
      },
    }),
  });
  const original = schema.getQueryType()?.getFields().greeting;
  expect(original).toBeDefined();
  Object.freeze(original?.args);
  Object.freeze(original);
  const features: GraphQLQueryFieldFeature[] = [
    {
      configure: (field) => ({
        ...field,
        args: { ...field.args, value: { type: GraphQLString } },
      }),
      prepareArgs: () => async (args) => ({ ...args, value: "prepared" }),
    },
  ];
  const mapped = prepareQuerySchema(
    configureQuerySchema(schema, features),
    features,
    new GraphQLExceptionFilter(new Logger()),
  );
  expect(
    mapped
      .getQueryType()
      ?.getFields()
      .greeting.args.map((arg) => arg.name),
  ).toEqual(["value"]);
  expect(
    await graphql({ schema: mapped, source: '{ greeting(value: "request") }' }),
  ).toEqual({ data: { greeting: "prepared" } });
  expect(original?.args).toEqual([]);
  expect(original?.resolve).toBe(resolve);
  expect(await graphql({ schema, source: "{ greeting }" })).toEqual({
    data: { greeting: "original" },
  });
});
