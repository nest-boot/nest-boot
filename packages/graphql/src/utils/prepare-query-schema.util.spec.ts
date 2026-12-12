import { MapperKind, mapSchema } from "@graphql-tools/utils";
import { Logger } from "@nestjs/common";
import {
  graphql,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
} from "graphql/index.js";

import { GraphQLExceptionFilter } from "../graphql.exception-filter.js";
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
  const mapped = prepareQuerySchema(
    configured,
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
  ).toEqual({ data: { greeting: "first-second" } });
  expect(original?.args).toEqual([]);
  expect(original?.resolve).toBe(resolve);
  expect(await graphql({ schema, source: "{ greeting }" })).toEqual({
    data: { greeting: "original" },
  });
});
